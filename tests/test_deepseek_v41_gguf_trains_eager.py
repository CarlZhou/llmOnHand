# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2023-present Daniel Han-Chen & the Unsloth team. All rights reserved. Modified for llmOnHand on 2026-12-14.
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

import os

import pytest

loader = pytest.importorskip("llmonhand.models.loader")


@pytest.fixture(autouse = True)
def _env(monkeypatch):
    monkeypatch.delenv("LLMONHAND_DSV41_GGUF_COMPILE", raising = False)
    monkeypatch.delenv("LLMONHAND_COMPILE_DISABLE", raising = False)


def test_packed_gguf_trains_eager(capsys):
    assert loader._dsv41_gguf_trains_eager(True)
    assert "DeepSeek-V4.1 GGUF trains without torch.compile" in capsys.readouterr().out


def test_not_packed_keeps_compile():
    assert not loader._dsv41_gguf_trains_eager(False)


def test_opt_in_keeps_compile(monkeypatch):
    monkeypatch.setenv("LLMONHAND_DSV41_GGUF_COMPILE", "1")
    assert not loader._dsv41_gguf_trains_eager(True)


def test_already_disabled_is_quiet(monkeypatch, capsys):
    monkeypatch.setenv("LLMONHAND_COMPILE_DISABLE", "1")
    assert loader._dsv41_gguf_trains_eager(True)
    assert capsys.readouterr().out == ""
    loader._set_partial_compile_disable()
    assert os.environ["LLMONHAND_COMPILE_DISABLE"] == "1"
