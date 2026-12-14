# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2023-present Daniel Han-Chen & the Unsloth team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""No native library: every handle exists but raises when called and has no ctypes `restype`,
which is how callers (llmOnHand's native_kernels_ready, bitsandbytes' own error mock) tell a
missing native library apart from a loaded one."""

import torch


def _is_rocm_torch(torch):
    # Inlined, not imported: this stands in for bitsandbytes, which can be imported before llmonhand. The +rocm
    # version tag backs up a build that leaves torch.version.hip unset.
    if getattr(torch.version, "hip", None):
        return True
    version = getattr(torch, "__version__", None)
    if type(version) is not str:
        version = getattr(getattr(torch, "version", None), "__version__", None)
    if type(version) is not str:
        version = str(version or "")
    return "rocm" in version.lower()


HIP_ENVIRONMENT = _is_rocm_torch(torch)
ROCM_WARP_SIZE_64 = False
BNB_BACKEND = "llmOnHand"


class _MissingNativeFunction:
    __slots__ = ("name",)

    def __init__(self, name):
        self.name = name

    def __call__(self, *args, **kwargs):
        raise RuntimeError(
            f"llmOnHand: `{self.name}` is a bitsandbytes native function, and this is llmOnHand's "
            "bitsandbytes stand-in (bitsandbytes is not installed or its native library could "
            "not load). Install bitsandbytes for this code path."
        )


class _MissingNativeLibrary:
    compiled_with_cuda = False

    def __getattr__(self, name):
        if name.startswith("__"):
            raise AttributeError(name)
        return _MissingNativeFunction(name)


lib = _MissingNativeLibrary()
