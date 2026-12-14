# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""Packed / padding-free rows match one process under tensor parallel (test_tp_packed_rows_gloo.py), so SFT
turns padding-free on by itself under LLMONHAND_TP_SIZE exactly as it does on one GPU, and an explicit request
is kept."""

from types import SimpleNamespace

import pytest

torch = pytest.importorskip("torch")
from torch import nn  # noqa: E402

trainer_module = pytest.importorskip("llmonhand.trainer")
if not hasattr(trainer_module, "_patch_sft_trainer_auto_packing"):
    pytest.skip("llmonhand.trainer is a shim here", allow_module_level = True)


class _TakesKwargs(nn.Module):
    def forward(
        self,
        input_ids = None,
        **kwargs,
    ):
        return None


class _StubSFTTrainer:
    def __init__(
        self,
        model = None,
        args = None,
        **kwargs,
    ):
        self.model = model
        self.args = args


def _init(monkeypatch, tp, packing, padding_free):
    for name in ("enable_padding_free_metadata", "enable_sample_packing"):
        monkeypatch.setattr(trainer_module, name, lambda model, trainer: None)
    for name in ("LLMONHAND_RETURN_LOGITS", "LLMONHAND_PP_SIZE", "LLMONHAND_CP_SIZE", "LLMONHAND_PARALLEL"):
        monkeypatch.delenv(name, raising = False)
    if tp is None:
        monkeypatch.delenv("LLMONHAND_TP_SIZE", raising = False)
    else:
        monkeypatch.setenv("LLMONHAND_TP_SIZE", str(tp))
    module = SimpleNamespace(SFTTrainer = _StubSFTTrainer)
    trainer_module._patch_sft_trainer_auto_packing(module)
    config = SimpleNamespace(packing = packing, padding_free = padding_free, max_length = 64)
    module.SFTTrainer(model = _TakesKwargs(), args = config)
    return config


def test_auto_padding_free_under_tensor_parallel_matches_one_gpu(monkeypatch):
    control = _init(monkeypatch, None, False, None)
    if control.padding_free is not True:
        pytest.skip(
            "this setup does not turn padding-free on automatically, so there is nothing to compare"
        )
    config = _init(monkeypatch, 2, False, None)
    assert config.padding_free is True and not config.packing, config


def test_explicit_padding_free_is_kept_under_tensor_parallel(monkeypatch):
    config = _init(monkeypatch, 2, False, True)
    assert config.padding_free is True, config
