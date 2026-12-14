# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

"""`llmonhand install-kernels`, reached before typer is imported: notebooks install llmonhand with --no-deps."""

import sys
from importlib.util import find_spec
from pathlib import Path


def main(argv):
    spec = find_spec("studio")
    roots = list(spec.submodule_search_locations or []) if spec else []
    roots.append(str(Path(__file__).resolve().parent.parent / "studio"))
    backend = next(
        (
            Path(r) / "backend"
            for r in roots
            if (Path(r) / "backend" / "utils" / "kernel_install.py").is_file()
        ),
        None,
    )
    if backend is None:
        print(
            "llmOnHand: studio/backend is missing from this install; cannot resolve kernel wheels.",
            file = sys.stderr,
        )
        return 1
    # The backend imports its siblings as top-level `utils.*`, as the Studio server does.
    sys.path.insert(0, str(backend))
    from utils.kernel_install import main as install_kernels_main

    return install_kernels_main(argv)
