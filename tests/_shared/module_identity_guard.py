# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""Names the test that leaves a file-less stand-in for llmonhand.trainer in sys.modules, then puts the real module back.

Importing llmonhand._cpu_init in a pytest process installs the CPU backend's own llmonhand.trainer for the whole process
(tests/test_gguf_fast_inference_cpu_packed.py once did). Every later ``import llmonhand.trainer`` in that xdist worker
then got it, so unrelated tests failed with ``cannot import name ... from 'llmonhand.trainer' (unknown location)`` or
``<module 'llmonhand.trainer'> has no attribute ...``, depending only on which tests the worker ran first.

Only llmonhand.trainer: many test modules deliberately keep a stand-in ``llmonhand`` package for their whole module."""

from __future__ import annotations

import sys
import warnings

GUARDED = ("llmonhand.trainer",)
_REAL: dict = {}


def _is_real(module) -> bool:
    return module is not None and bool(getattr(module, "__file__", None))


def _remember() -> None:
    for name in GUARDED:
        module = sys.modules.get(name)
        if _is_real(module):
            _REAL[name] = module


def _restore() -> list[str]:
    """Put back each guarded module a file-less stand-in replaced; the stand-ins' reprs, for the report."""
    replaced = []
    for name in GUARDED:
        real = _REAL.get(name)
        now = sys.modules.get(name)
        if real is None or now is real or (now is not None and _is_real(now)):
            continue
        if now is None:
            continue  # dropped, not replaced: the next import loads the real file again
        replaced.append(f"{name} -> {now!r}")
        sys.modules[name] = real
        parent, _, child = name.rpartition(".")
        if parent and _is_real(sys.modules.get(parent)):
            setattr(sys.modules[parent], child, real)
    return replaced


def before_test() -> None:
    """A stand-in present when a test starts came from collection or an earlier test that slipped past; fix it."""
    replaced = _restore()
    if replaced:
        warnings.warn(
            "a stand-in module was left in sys.modules before this test (at collection, or by a test this guard "
            "did not see) and was replaced by the real one: " + "; ".join(replaced),
            stacklevel = 2,
        )
    _remember()


def after_test() -> None:
    """Raise if the test just run left a stand-in behind; the real modules are restored first."""
    replaced = _restore()
    _remember()
    if replaced:
        raise AssertionError(
            "this test left a file-less stand-in for llmonhand.trainer in sys.modules, which every later "
            "`import llmonhand.trainer` in the worker would get (use monkeypatch.setitem(sys.modules, ...) so it is "
            "undone, or import llmonhand._cpu_init in a subprocess): " + "; ".join(replaced)
        )
