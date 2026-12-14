# SPDX-License-Identifier: AGPL-3.0-only

"""The web server can prepare optional ML imports without loading the model stack."""

import os
import sys
from importlib.machinery import ModuleSpec
from types import ModuleType

import zoo_compat


def test_discovery_is_lazy_and_preserves_the_core_module(monkeypatch):
    monkeypatch.setattr(sys, "meta_path", list(sys.meta_path))
    monkeypatch.setattr(zoo_compat, "find_spec", lambda name: ModuleSpec(name, None))
    for name in ("llmonhand", "unsloth", "unsloth_zoo"):
        monkeypatch.delitem(sys.modules, name, raising = False)
    # Isolate the process-wide settings written by the bridge.
    monkeypatch.setattr(os, "environ", {"LLMONHAND_COMPILE_LOCATION": "/cache"})
    zoo_compat.configure_zoo()
    zoo_compat.configure_zoo()
    assert sys.meta_path.count(zoo_compat._CoreAlias) == 1
    assert os.environ["UNSLOTH_IS_PRESENT"] == "1"
    assert os.environ["UNSLOTH_COMPILE_LOCATION"] == "/cache"
    spec = zoo_compat._CoreAlias.find_spec("unsloth")
    assert zoo_compat._CoreAlias.find_spec("unrelated") is None
    assert "llmonhand" not in sys.modules and "unsloth_zoo" not in sys.modules

    core = ModuleType("llmonhand")
    monkeypatch.setitem(sys.modules, "llmonhand", core)
    alias = ModuleType(spec.name)
    monkeypatch.setitem(sys.modules, spec.name, alias)
    spec.loader.exec_module(alias)
    assert sys.modules[spec.name] is core
