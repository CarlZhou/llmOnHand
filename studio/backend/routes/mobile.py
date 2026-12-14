# SPDX-License-Identifier: AGPL-3.0-only

"""Authenticated chat model discovery for the llmOnHand mobile clients."""

import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from auth.authentication import (
    authenticated_via_api_key,
    get_current_subject,
    request_admitted_without_credential,
)
from core.inference.load_policy import LoadPolicy, current_load_policy
from core.inference.providers import (
    answers_decisions_only,
    get_connectable_provider_info,
    provider_default_models,
)
from routes import inference, providers
from utils.openai_auto_switch_settings import get_openai_auto_switch_enabled

router = APIRouter()


class MobileModel(BaseModel):
    id: str
    provider_id: Optional[str]
    provider: str
    display_name: str


class MobileModels(BaseModel):
    data: list[MobileModel]


def _connection_models(subject: str) -> list[MobileModel]:
    # The account-scoped provider store applies the owner's sharing policy and
    # model allowlist. Never expand a shared selection with other catalog IDs.
    configs = providers.list_provider_configs(subject, via_api_key = True)
    defaults = None
    models = []
    for config in configs:
        kind = config.provider_type
        if not config.is_enabled or answers_decisions_only(kind, config.api_type):
            continue
        info = get_connectable_provider_info(kind)
        if info is None or not info.get("supports_streaming"):
            continue
        if not (config.base_url or info.get("base_url")):
            continue
        # A self-hosted endpoint may intentionally have no API key.
        if config.auth_status != "connected" and (
            config.auth_kind != "api_key" or info.get("api_key_url")
        ):
            continue
        selected = config.models
        if not selected and not config.shared_by_owner and config.auth_kind == "api_key":
            if defaults is None:
                defaults = providers.cached_catalog_models()
            selected = provider_default_models(kind, defaults)
        for model_id in selected:
            if not model_id.strip() or model_id == "default":
                continue
            models.append(
                MobileModel(
                    id = model_id,
                    provider_id = config.id,
                    provider = config.display_name or info["display_name"],
                    display_name = model_id,
                )
            )
    return models


@router.get("/models")
async def list_mobile_models(
    request: Request,
    response: Response,
    current_subject: str = Depends(get_current_subject),
    via_api_key: bool = Depends(authenticated_via_api_key),
) -> MobileModels:
    """Send the selected id as model and any provider_id to /v1/chat/completions."""
    if request_admitted_without_credential(request):
        raise HTTPException(status_code = 401, detail = "Sign in or supply a server API key.")
    response.headers["Cache-Control"] = "private, no-store"
    local = await inference.openai_list_models(current_subject = current_subject)
    # Chat completions cannot activate a cached model when switching is off.
    loaded_only = current_load_policy() is LoadPolicy.NEVER or not await asyncio.to_thread(
        get_openai_auto_switch_enabled
    )
    choices = {}
    for row in local["data"]:
        if row.get("task") and row["task"] != "text-generation":
            continue
        if loaded_only and not row.get("loaded"):
            continue
        model_id = row.get("id")
        # The external:: prefix has special meaning in chat completions. Only
        # expose those connections through the filtered provider list below.
        if not model_id or model_id.startswith("external::") or row.get("provider_id"):
            continue
        choices[None, model_id] = MobileModel(
            id = model_id,
            provider_id = None,
            provider = "Local",
            display_name = row.get("display_name") or model_id,
        )
    # A normal server API key cannot use saved provider secrets. Keep the
    # connection picker limited to signed-in sessions, just like the web app.
    if not via_api_key:
        for model in await asyncio.to_thread(_connection_models, current_subject):
            choices[model.provider_id, model.id] = model
    return MobileModels(data = list(choices.values()))
