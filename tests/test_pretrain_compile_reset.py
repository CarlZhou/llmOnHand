# llmOnHand - 2x faster, 60% less VRAM LLM training and finetuning
# Copyright 2023-present Daniel Han-Chen, Michael Han-Chen & the Unsloth team. All rights reserved. Modified for llmOnHand on 2026-12-14.
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Lesser General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Lesser General Public License for more details.

"""A grad-enabled forward before train() poisons the AOTAutograd backward cache; train() resets it."""

from __future__ import annotations

import warnings

import llmonhand  # noqa: F401  (installs the llmonhand patches the functions live behind)

import torch

from llmonhand.models._utils import (
    _llmonhand_install_pretrain_detector,
    _llmonhand_reset_stray_compile_cache,
)


class _Trainer:
    """Minimal ``self`` stand-in: the reset only reads ``self.model``."""


def test_reset_helper_is_importable_and_exported():
    from llmonhand.models import _utils
    assert callable(_utils._llmonhand_reset_stray_compile_cache)
    assert "_llmonhand_reset_stray_compile_cache" in _utils.__all__


def test_fresh_install_starts_unseen():
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    marker = m._llmonhand_pretrain_marker
    assert marker["seen"] is False
    assert "hook" in marker


def test_reinstall_with_live_hook_preserves_seen():
    # Re-entering get_peft_model must keep the recorded poisoning, or train() skips the reset.
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    hook = m._llmonhand_pretrain_marker["hook"]
    m._llmonhand_pretrain_marker["seen"] = True

    _llmonhand_install_pretrain_detector(m)
    marker = m._llmonhand_pretrain_marker
    assert marker["seen"] is True
    assert marker["hook"] is hook


def test_reinstall_after_teardown_resets_and_reregisters():
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    marker = m._llmonhand_pretrain_marker
    marker["seen"] = True
    marker.pop("hook").remove()

    _llmonhand_install_pretrain_detector(m)
    assert marker["seen"] is False
    assert "hook" in marker


def test_grad_enabled_forward_marks_seen_no_grad_does_not():
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    with torch.no_grad():
        m(torch.zeros(1, 2))
    assert m._llmonhand_pretrain_marker["seen"] is False
    m(torch.zeros(1, 2))
    assert m._llmonhand_pretrain_marker["seen"] is True


def test_reset_clears_seen_and_warns_when_a_stray_forward_was_seen(monkeypatch):
    # Pin compile on: the reset is skipped when LLMONHAND_COMPILE_DISABLE=1, which CI may set.
    monkeypatch.setenv("LLMONHAND_COMPILE_DISABLE", "0")
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    m._llmonhand_pretrain_marker["seen"] = True
    trainer = _Trainer()
    trainer.model = m

    with warnings.catch_warnings(record = True) as caught:
        warnings.simplefilter("always")
        _llmonhand_reset_stray_compile_cache(trainer)

    assert any("manual forward/backward" in str(w.message) for w in caught)
    assert "hook" not in m._llmonhand_pretrain_marker
    assert m._llmonhand_pretrain_marker["seen"] is False


def test_reset_tears_down_hook_even_when_not_seen(monkeypatch):
    monkeypatch.setenv("LLMONHAND_COMPILE_DISABLE", "0")
    m = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(m)
    trainer = _Trainer()
    trainer.model = m

    with warnings.catch_warnings(record = True) as caught:
        warnings.simplefilter("always")
        _llmonhand_reset_stray_compile_cache(trainer)

    assert not any("manual forward/backward" in str(w.message) for w in caught)
    assert "hook" not in m._llmonhand_pretrain_marker
    assert m._llmonhand_pretrain_marker["seen"] is False


def test_reset_walks_wrapper_chain_to_reach_a_nested_marker():
    inner = torch.nn.Linear(2, 2)
    _llmonhand_install_pretrain_detector(inner)
    inner._llmonhand_pretrain_marker["seen"] = True

    class _Wrapper:
        pass

    outer = _Wrapper()
    outer.base_model = inner
    trainer = _Trainer()
    trainer.model = outer

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        _llmonhand_reset_stray_compile_cache(trainer)

    assert "hook" not in inner._llmonhand_pretrain_marker
    assert inner._llmonhand_pretrain_marker["seen"] is False
