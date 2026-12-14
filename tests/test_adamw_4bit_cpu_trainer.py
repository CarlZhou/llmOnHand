# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""optim = "adamw_4bit_llmonhand" on the CPU backend: the CPU argument normalization swaps the adamw_torch placeholder
for adamw_torch_fused, which used to drop the 4-bit marker so the Trainer silently built torch AdamW; the CPU
LlmOnHandTrainingArguments also refused the name outright. Fresh CPU interpreter (no GPU visible) with `import llmonhand`."""

import json
import os
import subprocess
import sys
import textwrap

import pytest

pytest.importorskip("torch")
pytest.importorskip("transformers")

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BODY = r"""
import json, tempfile
import torch
import llmonhand
from llmonhand import LlmOnHandTrainingArguments
from llmonhand.optimizers.muon import build_training_args
from llmonhand.optimizers.adamw_4bit import is_adamw_4bit_marked
import transformers

out = {"backend_cpu": not torch.cuda.is_available()}
model = torch.nn.Sequential(torch.nn.Linear(128, 128))
d = tempfile.mkdtemp()
fresh = LlmOnHandTrainingArguments(output_dir = d, optim = "adamw_4bit_llmonhand", report_to = "none")
saved = fresh.to_dict()
for how in ("build_training_args", "direct", "rebuilt", "parser", "renormalized", "trl_sftconfig"):
    kw = dict(output_dir = d, optim = "adamw_4bit_llmonhand", report_to = "none", learning_rate = 1e-3)
    try:
        if how == "build_training_args":
            args = build_training_args(LlmOnHandTrainingArguments, **kw)
        elif how == "direct":
            args = LlmOnHandTrainingArguments(**kw)
        elif how == "trl_sftconfig":  # stock TRL SFTConfig, as CPU scripts write it
            import trl

            args = trl.SFTConfig(**kw)
        elif how == "rebuilt":  # arguments rebuilt from a saved config's optim / optim_args
            args = LlmOnHandTrainingArguments(output_dir = d, optim = saved["optim"], optim_args = saved["optim_args"],
                                            report_to = "none", learning_rate = 1e-3)
        elif how == "renormalized":  # SFTTrainer legacy kwargs normalize the arguments again
            from unsloth_zoo.cpu.trainer import normalize_cpu_training_arguments
            args = LlmOnHandTrainingArguments(**kw)
            normalize_cpu_training_arguments(args)
        else:
            parser = transformers.HfArgumentParser(LlmOnHandTrainingArguments)
            (args,) = parser.parse_args_into_dataclasses(
                ["--output_dir", d, "--optim", "adamw_4bit_llmonhand", "--report_to", "none", "--learning_rate", "1e-3"]
            )
    except Exception as error:
        out[how] = {"error": f"{type(error).__name__}: {error}"[:300]}
        continue
    trainer = transformers.Trainer(model = model, args = args)
    opt = trainer.create_optimizer()
    inner = getattr(opt, "optimizer", opt)
    for p in model.parameters():
        p.grad = torch.randn_like(p)
    before = model[0].weight.detach().clone()
    inner.step()
    out[how] = {"marked": is_adamw_4bit_marked(args), "optim": str(getattr(args.optim, "value", args.optim)),
                "cls": type(inner).__name__, "moved": not torch.equal(before, model[0].weight)}
plain = LlmOnHandTrainingArguments(output_dir = d, optim = "adamw_torch", report_to = "none")
out["plain"] = {"marked": is_adamw_4bit_marked(plain),
                "cls": type(transformers.Trainer(model = model, args = plain).create_optimizer()).__name__}
print("OUT " + json.dumps(out))
"""


def test_cpu_trainer_builds_the_4bit_adamw():
    env = {
        k: v
        for k, v in os.environ.items()
        if k not in ("LLMONHAND_DISABLE_CPU_FALLBACK", "PYTEST_ADDOPTS")
    }
    env.update(CUDA_VISIBLE_DEVICES = "", LLMONHAND_FORCE_CPU = "1")
    env["PYTHONPATH"] = os.pathsep.join(filter(None, [REPO, os.environ.get("PYTHONPATH")]))
    proc = subprocess.run(
        [sys.executable, "-c", textwrap.dedent(BODY)],
        capture_output = True,
        text = True,
        env = env,
        timeout = 900,
        cwd = REPO,
    )
    assert proc.returncode == 0, proc.stdout[-4000:] + proc.stderr[-8000:]
    out = json.loads([l for l in proc.stdout.splitlines() if l.startswith("OUT ")][-1][4:])
    assert out["backend_cpu"], out
    for how in (
        "build_training_args",
        "direct",
        "rebuilt",
        "parser",
        "renormalized",
        "trl_sftconfig",
    ):
        row = out[how]
        assert row.get("cls") == "AdamW4bitFromTrainer" and row["marked"] and row["moved"], (
            how,
            out,
        )
    assert not out["plain"]["marked"] and out["plain"]["cls"] != "AdamW4bitFromTrainer", out
