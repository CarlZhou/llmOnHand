# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. Modified for llmOnHand on 2026-12-14.

"""accelerate's FSDP2 keeps optim = 'adamw_8bit': a bitsandbytes Adam / AdamW steps each rank's local shard after
Accelerator._prepare_fsdp2, and a bitsandbytes optimizer that cannot is refused before the first step."""

from __future__ import annotations


import pytest

pytest.importorskip("trl")


def test_accelerate_fsdp2_prepare_localizes_bitsandbytes_adamw():
    bnb = pytest.importorskip("bitsandbytes")
    import torch

    from llmonhand.models.fsdp2 import _localize_or_refuse_bnb
    from llmonhand.models.fsdp2_bnb_optim import is_local_shard_bnb_optimizer

    p = torch.nn.Parameter(torch.zeros(8))
    opt = bnb.optim.AdamW8bit([p], lr = 1e-3)
    _localize_or_refuse_bnb([p, opt])
    assert is_local_shard_bnb_optimizer(opt)

    torch_opt = torch.optim.AdamW([torch.nn.Parameter(torch.zeros(8))])
    _localize_or_refuse_bnb([torch_opt])  # torch optimizers pass untouched
    assert not is_local_shard_bnb_optimizer(torch_opt)


def test_accelerate_fsdp2_refuses_bnb_that_cannot_step_local_shards(monkeypatch):
    bnb = pytest.importorskip("bitsandbytes")
    import torch

    from llmonhand.models.fsdp2 import _localize_or_refuse_bnb
    from llmonhand.models.fsdp2_bnb_optim import is_local_shard_bnb_optimizer

    lamb = bnb.optim.LAMB8bit([torch.nn.Parameter(torch.zeros(8))], lr = 1e-4)
    with pytest.raises(ValueError, match = "llmOnHand: FSDP2 .*LAMB8bit.*adamw_torch"):
        _localize_or_refuse_bnb([lamb])
    # Lion and AdEMAMix update elementwise: they step local shards like AdamW.
    for cls in (bnb.optim.Lion8bit, bnb.optim.AdEMAMix8bit):
        opt = cls([torch.nn.Parameter(torch.zeros(8))], lr = 1e-4)
        _localize_or_refuse_bnb([opt])
        assert is_local_shard_bnb_optimizer(opt)

    monkeypatch.setenv("LLMONHAND_FSDP2_BNB_LOCAL", "0")
    opt = bnb.optim.AdamW8bit([torch.nn.Parameter(torch.zeros(8))], lr = 1e-3)
    with pytest.raises(ValueError, match = "LLMONHAND_FSDP2_BNB_LOCAL=0"):
        _localize_or_refuse_bnb([opt])
