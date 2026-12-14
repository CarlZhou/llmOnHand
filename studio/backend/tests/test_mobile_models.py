# SPDX-License-Identifier: AGPL-3.0-only

"""Exercise the phone's discovery and streaming requests without a GPU or live provider."""

import asyncio
import json
import secrets

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from auth import authentication, storage
from core.inference import external_provider, providers
from routes import inference, mobile
from storage import credential_secrets, providers_db
from utils import keyless_api_access

from .mcp_harness import isolated_auth, owner_auth  # noqa: F401

MODELS = "/api/mobile/models"
OWNER = storage.DEFAULT_ADMIN_USERNAME


@pytest.fixture
def client(owner_auth, monkeypatch):
    async def local_models(*, quant_pins):
        assert quant_pins
        return [
            {"id": "running", "loaded": True, "display_name": "On this server"},
            {"id": "cached", "loaded": False},
            {"id": "speech", "loaded": True, "task": "text-to-speech"},
            {"id": "external::work::running"},
        ]

    monkeypatch.setattr(inference, "_openai_catalog_with_aliases", local_models)
    monkeypatch.setattr(mobile, "get_openai_auto_switch_enabled", lambda: True)
    monkeypatch.setattr(
        credential_secrets, "get_or_create_credential_encryption_key", lambda: b"x" * 32
    )
    app = FastAPI()
    app.include_router(mobile.router, prefix = "/api/mobile")
    app.include_router(inference.router, prefix = "/v1")
    with TestClient(app) as session:
        yield session


def _session(username = OWNER):
    return {"Authorization": "Bearer " + authentication.create_access_token(username)}


def _provider(name, kind, *models, shared = False):
    providers_db.create_provider(
        id = name,
        display_name = name.title(),
        provider_type = kind,
        models = list(models),
        available_models = [*models, "unselected"],
        base_url = providers.get_base_url(kind) or "https://private.example/v1",
        extra_headers = {"x-private": "private-header"},
        shared = shared,
    )
    if kind != "custom":
        credential_secrets.save_provider_api_key(name, "test-credential")


def test_requires_a_real_credential_even_with_keyless_enabled(client, monkeypatch):
    assert client.get(MODELS).status_code in (401, 403)
    monkeypatch.setattr(keyless_api_access, "keyless_request_allowed", lambda request: True)
    assert client.get(MODELS).status_code == 401


@pytest.mark.parametrize(
    "access,expected", [("full", ["running", "cached"]), ("inference", ["running"])]
)
def test_server_keys_only_see_permitted_local_chat_models(client, access, expected):
    _provider("work", "openai", "private")
    key, _ = storage.create_api_key(OWNER, "phone", access = access)
    response = client.get(MODELS, headers = {"Authorization": "Bearer " + key})
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()["data"]] == expected


def test_no_cold_models_when_switching_is_disabled(client, monkeypatch):
    monkeypatch.setattr(mobile, "get_openai_auto_switch_enabled", lambda: False)
    response = client.get(MODELS, headers = _session())
    assert [item["id"] for item in response.json()["data"]] == ["running"]


def test_connection_without_a_selection_uses_the_web_catalog_defaults(client, monkeypatch):
    _provider("work", "openai")
    monkeypatch.setattr(mobile.providers, "cached_catalog_models", lambda: {"openai": ["gpt-test"]})
    response = client.get(MODELS, headers = _session())
    assert [item["id"] for item in response.json()["data"] if item["provider_id"]] == ["gpt-test"]


def test_session_lists_active_chat_choices_without_provider_secrets(client):
    _provider("work", "openai", "running", "running")
    _provider("lab", "custom", "running")
    _provider("off", "anthropic", "disabled")
    providers_db.update_provider("off", is_enabled = False)
    _provider("decisions", "liquid", "non-chat")
    _provider("disconnected", "gemini", "no-key")
    credential_secrets.delete_provider_api_key("disconnected")
    response = client.get(MODELS, headers = _session())
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["cache-control"]
    assert response.json() == {
        "data": [
            {
                "id": "running",
                "provider_id": None,
                "provider": "Local",
                "display_name": "On this server",
            },
            {"id": "cached", "provider_id": None, "provider": "Local", "display_name": "cached"},
            {"id": "running", "provider_id": "work", "provider": "Work", "display_name": "running"},
            {"id": "running", "provider_id": "lab", "provider": "Lab", "display_name": "running"},
        ]
    }


def test_managed_user_only_sees_shared_and_allowlisted_connections(client):
    _provider("mine", "openai", "permitted")
    _provider("shared", "anthropic", "permitted", "restricted", shared = True)
    storage.create_initial_user("alice", "alice-password", secrets.token_urlsafe(32))
    storage.set_account_model_allowlist(storage.get_account("alice").account_id, ["permitted"])
    response = client.get(MODELS, headers = _session("alice"))
    assert response.status_code == 200, response.text
    assert [
        (item["provider_id"], item["id"]) for item in response.json()["data"] if item["provider_id"]
    ] == [("shared", "permitted")]


@pytest.mark.parametrize(
    "kind,model,header,events",
    [
        (
            "openai",
            "gpt-5.5",
            "authorization",
            [
                {"type": "response.output_text.delta", "delta": "pong"},
                {"type": "response.completed", "response": {"output": []}},
            ],
        ),
        (
            "anthropic",
            "claude-haiku-4-5",
            "x-api-key",
            [
                {
                    "type": "content_block_delta",
                    "index": 0,
                    "delta": {"type": "text_delta", "text": "pong"},
                },
                {"type": "message_stop"},
            ],
        ),
        (
            "gemini",
            "gemini-2.5-flash",
            "x-goog-api-key",
            [{"candidates": [{"content": {"parts": [{"text": "pong"}]}, "finishReason": "STOP"}]}],
        ),
        (
            "custom",
            "publisher/chat:free",
            "authorization",
            [{"choices": [{"index": 0, "delta": {"content": "pong"}, "finish_reason": "stop"}]}],
        ),
    ],
)
def test_saved_provider_selection_streams_on_chat_route(
    client, monkeypatch, kind, model, header, events
):
    _provider("work", kind, model)
    if kind == "custom":
        credential_secrets.save_provider_api_key("work", "test-credential")
    headers = _session()
    choice = client.get(MODELS, headers = headers).json()["data"][-1]
    assert choice["id"] == model and choice["provider_id"] == "work"
    sent = []

    def reply(request):
        sent.append(request)
        body = "".join(
            (f"event: {event['type']}\n" if "type" in event else "")
            + f"data: {json.dumps(event)}\n\n"
            for event in events
        )
        if kind == "custom":
            body += "data: [DONE]\n\n"
        return httpx.Response(200, text = body, headers = {"Content-Type": "text/event-stream"})

    upstream = httpx.AsyncClient(transport = httpx.MockTransport(reply))
    monkeypatch.setattr(external_provider, "_http_client", upstream)
    try:
        response = client.post(
            "/v1/chat/completions",
            headers = headers,
            json = {
                "model": choice["id"],
                "provider_id": choice["provider_id"],
                "external_model": choice["id"],
                "stream": True,
                "messages": [{"role": "user", "content": "ping"}],
            },
        )
    finally:
        asyncio.run(upstream.aclose())
    assert response.status_code == 200, response.text
    assert "pong" in response.text and "[DONE]" in response.text, response.text
    assert "test-credential" not in response.text
    assert sent[-1].headers[header].endswith("test-credential")
    assert model in str(sent[-1].url) or json.loads(sent[-1].content)["model"] == model
