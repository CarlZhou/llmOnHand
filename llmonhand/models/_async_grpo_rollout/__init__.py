# llmOnHand - 2x faster, 60% less VRAM LLM training and finetuning
# Copyright 2023-present Daniel Han-Chen, Michael Han-Chen & the Unsloth team. All rights reserved. Modified for llmOnHand on 2026-12-14.
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published
# by the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

"""Holds a module the AsyncGRPO rollout process imports without importing llmOnHand (see _llmonhand_async_grpo_rollout)."""

import os
import sys

__all__ = ["load_rollout_module"]

_DIR = os.path.dirname(os.path.abspath(__file__))


def load_rollout_module():
    """The rollout helpers as the top-level module `_llmonhand_async_grpo_rollout`.

    Its directory goes on sys.path, which multiprocessing's spawn copies into the child, so a function from it
    pickles by reference to a module the rollout process can import without importing llmOnHand."""
    if _DIR not in sys.path:
        sys.path.append(_DIR)
    import _llmonhand_async_grpo_rollout

    return _llmonhand_async_grpo_rollout
