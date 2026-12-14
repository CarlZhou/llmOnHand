# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""tests/_shared/module_identity_guard.py restores a real llmonhand.trainer a leaked stand-in replaced, and names it."""

import sys
import types

import pytest

import module_identity_guard as guard


@pytest.fixture
def real_trainer(monkeypatch):
    real = types.ModuleType("llmonhand.trainer")
    real.__file__ = "/repo/llmonhand/trainer.py"
    monkeypatch.setitem(sys.modules, "llmonhand.trainer", real)
    # The guard also re-binds the parent's attribute (`import llmonhand.trainer as t` reads it): undo that too.
    if sys.modules.get("llmonhand") is not None:
        monkeypatch.setattr(sys.modules["llmonhand"], "trainer", real, raising = False)
    monkeypatch.setattr(guard, "_REAL", {})
    guard._remember()
    return real


def test_a_leaked_stand_in_is_named_and_the_real_module_restored(real_trainer):
    sys.modules["llmonhand.trainer"] = types.ModuleType(
        "llmonhand.trainer"
    )  # the leak: no monkeypatch undo
    with pytest.raises(AssertionError, match = "llmonhand.trainer -> <module 'llmonhand.trainer'>"):
        guard.after_test()
    assert sys.modules["llmonhand.trainer"] is real_trainer


def test_a_stand_in_found_at_setup_is_replaced_with_a_warning(real_trainer):
    sys.modules["llmonhand.trainer"] = types.ModuleType("llmonhand.trainer")
    with pytest.warns(UserWarning, match = "replaced by the real one"):
        guard.before_test()
    assert sys.modules["llmonhand.trainer"] is real_trainer


def test_a_reimported_real_module_and_a_dropped_entry_are_left_alone(real_trainer, monkeypatch):
    again = types.ModuleType("llmonhand.trainer")
    again.__file__ = "/repo/llmonhand/trainer.py"
    sys.modules["llmonhand.trainer"] = again
    guard.after_test()
    assert sys.modules["llmonhand.trainer"] is again
    monkeypatch.delitem(sys.modules, "llmonhand.trainer")
    guard.after_test()
    assert "llmonhand.trainer" not in sys.modules
