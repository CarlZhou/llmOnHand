# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""Opt-in LLMONHAND_NVTX=1 phase ranges for nsys/torch.profiler. Ranges wrap trainer methods, outside torch.compile."""

import functools
import os

import torch

__all__ = [
    "NVTX_ENABLED",
    "nvtx_range",
    "install_nvtx_ranges",
    "maybe_install_nvtx_ranges",
]

NVTX_ENABLED = os.environ.get("LLMONHAND_NVTX", "0").strip().lower() not in (
    "",
    "0",
    "false",
    "no",
    "off",
)

_USE_CUDA_NVTX = None


def _use_cuda_nvtx():
    global _USE_CUDA_NVTX
    if _USE_CUDA_NVTX is None:
        try:
            _USE_CUDA_NVTX = bool(torch.cuda.is_available()) and hasattr(torch.cuda, "nvtx")
        except Exception:
            _USE_CUDA_NVTX = False
    return _USE_CUDA_NVTX


class nvtx_range:
    __slots__ = ("name", "_rf", "_nvtx")

    def __init__(self, name):
        self.name = name
        self._rf = None
        self._nvtx = False

    def __enter__(self):
        self._rf = torch.autograd.profiler.record_function(self.name)
        self._rf.__enter__()
        if _use_cuda_nvtx():
            try:
                torch.cuda.nvtx.range_push(self.name)
                self._nvtx = True
            except Exception:
                self._nvtx = False
        return self

    def __exit__(self, exc_type, exc, tb):
        if self._nvtx:
            self._nvtx = False
            try:
                torch.cuda.nvtx.range_pop()
            except Exception:
                pass
        rf, self._rf = self._rf, None
        if rf is not None:
            rf.__exit__(exc_type, exc, tb)
        return False


def _wrap_method(obj, attr, name):
    original = getattr(obj, attr, None)
    if original is None or not callable(original):
        return False
    if getattr(original, "_llmonhand_nvtx_wrapped", False):
        return False

    @functools.wraps(original)
    def wrapped(*args, **kwargs):
        with nvtx_range(name):
            return original(*args, **kwargs)

    wrapped._llmonhand_nvtx_wrapped = True
    setattr(obj, attr, wrapped)
    return True


# _generate is TRL >= 0.20 only; older TRL still gets the outer range.
_RL_METHODS = (
    ("_generate_and_score_completions", "llmonhand::grpo_generate_and_score"),
    ("_generate", "llmonhand::grpo_generate"),
    ("_calculate_rewards", "llmonhand::grpo_score"),
    ("_get_per_token_logps_and_entropies", "llmonhand::grpo_logprobs"),
)


def _optimizer_callback():
    from transformers import TrainerCallback
    class LlmOnHandNvtxOptimizerCallback(TrainerCallback):
        def __init__(self):
            self._range = None

        def on_pre_optimizer_step(self, args, state, control, **kwargs):
            if self._range is None:
                self._range = nvtx_range("llmonhand::optimizer_step")
                self._range.__enter__()

        def on_optimizer_step(self, args, state, control, **kwargs):
            r, self._range = self._range, None
            if r is not None:
                r.__exit__(None, None, None)

    return LlmOnHandNvtxOptimizerCallback()


def install_nvtx_ranges(trainer):
    if getattr(trainer, "_llmonhand_nvtx_installed", False):
        return []
    installed = []
    if _wrap_method(trainer, "compute_loss", "llmonhand::forward"):
        installed.append("llmonhand::forward")
    accelerator = getattr(trainer, "accelerator", None)
    if accelerator is not None and _wrap_method(accelerator, "backward", "llmonhand::backward"):
        installed.append("llmonhand::backward")
    handler = getattr(trainer, "callback_handler", None)
    if handler is not None:
        try:
            trainer.add_callback(_optimizer_callback())
            installed.append("llmonhand::optimizer_step")
        except Exception:
            pass
    for attr, name in _RL_METHODS:
        if _wrap_method(trainer, attr, name):
            installed.append(name)
    try:
        trainer._llmonhand_nvtx_installed = True
    except Exception:
        pass
    return installed


def maybe_install_nvtx_ranges(trainer):
    if not NVTX_ENABLED:
        return []
    try:
        return install_nvtx_ranges(trainer)
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning(f"llmOnHand: could not enable NVTX ranges ({exc}).")
        return []
