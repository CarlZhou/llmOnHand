# SPDX-License-Identifier: AGPL-3.0-only
"""Bridge the optional ML runtime's import contract without starting a GPU backend."""

import os
import sys
from importlib.util import find_spec, spec_from_loader


class _CoreAlias:
    """The ML dependency probes the original package name before importing torch.

    A real import from a dependency callback should reach the same core module,
    but a discovery probe must not initialize it in the web server.
    """

    @classmethod
    def find_spec(cls, fullname, path = None, target = None):
        if fullname == "unsloth" and find_spec("llmonhand") is not None:
            return spec_from_loader(fullname, cls, is_package = True)
        return None

    @staticmethod
    def create_module(spec):
        return None

    @staticmethod
    def exec_module(module):
        import llmonhand
        sys.modules[module.__name__] = llmonhand


def configure_zoo():
    """Translate only ML settings. Local paths and user-facing flags remain llmOnHand's."""
    if _CoreAlias not in sys.meta_path and (
        "unsloth_zoo" in sys.modules or find_spec("unsloth_zoo") is not None
    ):
        sys.meta_path.append(_CoreAlias)
    os.environ["UNSLOTH_IS_PRESENT"] = "1"
    for suffix in (
        "ALLOW_CPU",
        "AUTO_INSTALL",
        "COMPILE_DEBUG",
        "COMPILE_DISABLE",
        "COMPILE_LOCATION",
        "CPU_THREADS",
        "DISABLE_CPU_FALLBACK",
        "ENABLE_LOGGING",
        "FORCE_CPU",
        "FORCE_GPU_PATH",
        "HOME",
        "LLAMA_CPP_PATH",
        "OFFLINE",
    ):
        value = os.environ.get("LLMONHAND_" + suffix)
        if value is not None:
            os.environ["UNSLOTH_" + suffix] = value
