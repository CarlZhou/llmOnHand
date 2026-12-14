# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

"""`llmonhand chat --compare` must load the base column at the precision Studio loads the adapter at."""

import json
from types import SimpleNamespace

import pytest

from llmonhand_cli.commands.chat import _get_base_load_in_4bit


def _config(tmp_path, payload, base_model):
    (tmp_path / "adapter_config.json").write_text(json.dumps(payload))
    return SimpleNamespace(is_lora = True, path = str(tmp_path), base_model = base_model)


@pytest.mark.parametrize("recorded", [True, False])
def test_recorded_precision_wins(tmp_path, recorded):
    payload = {"llmonhand_training_method": "CPT", "llmonhand_load_in_4bit": recorded}
    assert _get_base_load_in_4bit(_config(tmp_path, payload, "unsloth/Qwen3-4B")) is recorded


@pytest.mark.parametrize(
    "method, base_model, expected",
    [
        ("CPT", "unsloth/Qwen3-4B", True),
        ("CPT", "unsloth/Qwen3-4B-unsloth-bnb-4bit", True),
        ("lora", "unsloth/Qwen3-4B-unsloth-bnb-4bit", False),
        ("qlora", "unsloth/Qwen3-4B", True),
        (None, "unsloth/Qwen3-4B", False),
    ],
)
def test_matches_studio_resolver(tmp_path, method, base_model, expected):
    payload = {"llmonhand_training_method": method} if method else {}
    assert _get_base_load_in_4bit(_config(tmp_path, payload, base_model)) is expected
