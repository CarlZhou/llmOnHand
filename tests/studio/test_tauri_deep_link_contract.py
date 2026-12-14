# SPDX-License-Identifier: AGPL-3.0-only
# Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

"""Desktop deep-link configuration, routing, and validation contracts."""

import json
from pathlib import Path
import shutil
import subprocess
import textwrap

import pytest

try:
    import tomllib
except ModuleNotFoundError:
    tomllib = pytest.importorskip("tomli")


REPO = Path(__file__).resolve().parents[2]
FRONTEND = REPO / "studio/frontend"
TAURI = REPO / "studio/src-tauri"
PARSER = FRONTEND / "src/features/deep-links/parse-deep-link.ts"
INTENT_GATE = FRONTEND / "src/features/deep-links/deep-link-intent.ts"
GGUF_FILENAME = FRONTEND / "src/features/hub/lib/gguf-filename.ts"


def test_llmonhand_deep_link_parser_guardrails(tmp_path: Path) -> None:
    if shutil.which("node") is None:
        pytest.skip("node not available")
    probe = subprocess.run(
        ["node", "--experimental-strip-types", "--version"],
        capture_output = True,
        text = True,
        timeout = 5,
    )
    if probe.returncode != 0:
        pytest.skip("node --experimental-strip-types not available")

    (tmp_path / "parse-deep-link.ts").write_text(
        PARSER.read_text(encoding = "utf-8"), encoding = "utf-8"
    )

    (tmp_path / "gguf-filename.ts").write_text(
        GGUF_FILENAME.read_text(encoding = "utf-8"), encoding = "utf-8"
    )

    (tmp_path / "deep-link-intent.ts").write_text(
        INTENT_GATE.read_text(encoding = "utf-8"), encoding = "utf-8"
    )
    script = textwrap.dedent("""
        import assert from "node:assert/strict";
        import { parseLlmOnHandDeepLink } from "./parse-deep-link.ts";

        import { createDeepLinkIntentGate } from "./deep-link-intent.ts";
        import {
          ggufFilenamesMatch,
          ggufSelectionOverrideMatchesIntent,
        } from "./gguf-filename.ts";

        const valid = new Map([
          [
            "llmonhand://open_from_hf?model=unsloth/Laguna-S-2.1-GGUF",
            { model: "unsloth/Laguna-S-2.1-GGUF" },
          ],
          [
            "llmonhand://open_from_hf/?model=org/repo_name",
            { model: "org/repo_name" },
          ],
          [
            "llmonhand://open_from_hf?model=org%2Frepo",
            { model: "org/repo" },
          ],
          [
            "llmonhand://open_from_hf?model=unsloth/Laguna-S-2.1-GGUF&file=Laguna-S-2.1-UD-IQ3_XXS.gguf",
            {
              model: "unsloth/Laguna-S-2.1-GGUF",
              file: "Laguna-S-2.1-UD-IQ3_XXS.gguf",
            },
          ],
          [
            "llmonhand://open_from_hf?file=weights%2Fmodel-Q4_K_M.gguf&model=org/repo",
            { model: "org/repo", file: "weights/model-Q4_K_M.gguf" },
          ],
          [
            `llmonhand://open_from_hf?model=${"a".repeat(96)}/${"b".repeat(96)}`,
            { model: `${"a".repeat(96)}/${"b".repeat(96)}` },
          ],
        ]);
        for (const [url, intent] of valid) {
          assert.deepEqual(parseLlmOnHandDeepLink(url), intent, url);
        }

        assert.equal(
          ggufFilenamesMatch(
            "weights/model-Q4_K_M-00002-of-00002.gguf",
            "weights/model-Q4_K_M-00001-of-00002.gguf",
          ),
          true,
        );
        assert.equal(
          ggufFilenamesMatch("model-Q4_K_M.GGUF", "model-q4_k_m.gguf"),
          true,
        );
        assert.equal(ggufFilenamesMatch("mmproj-F16.gguf", "model-F16.gguf"), false);

        assert.equal(ggufSelectionOverrideMatchesIntent("a.gguf", 2, "a.gguf", 2), true);
        assert.equal(ggufSelectionOverrideMatchesIntent("a.gguf", 2, "a.gguf", 1), false);

        let now = 1_000;
        const acceptIntent = createDeepLinkIntentGate(2_000, () => now);
        assert.equal(acceptIntent("org/repo", "a.gguf"), 1);
        assert.equal(acceptIntent("org/repo", "a.gguf"), null);
        assert.equal(acceptIntent("org/repo", "b.gguf"), 2);
        now = 3_000;
        assert.equal(acceptIntent("org/repo", "b.gguf"), 3);


        const invalid = [
          "",
          "https://open_from_hf?model=org/repo",
          "LLMONHAND://open_from_hf?model=org/repo",
          "llmonhand://OPEN_FROM_HF?model=org/repo",
          "llmonhand://open_from_hf/path?model=org/repo",
          "llmonhand://open_from_hf/%2e%2e?model=org/repo",
          "llmonhand://user@open_from_hf?model=org/repo",
          "llmonhand://open_from_hf:42?model=org/repo",
          "llmonhand://open_from_hf?model=org/repo#fragment",
          "llmonhand://open_from_hf?model=org/repo&download=true",

          "llmonhand://open_from_hf?model=org/repo&file=model.gguf&file=other.gguf",
          "llmonhand://open_from_hf?model=org/repo&file=",
          "llmonhand://open_from_hf?model=org/repo&file=../model.gguf",
          "llmonhand://open_from_hf?model=org/repo&file=%2Fmodel.gguf",
          "llmonhand://open_from_hf?model=org/repo&file=model.safetensors",
          "llmonhand://open_from_hf?model=org/repo&model=other/repo",
          "llmonhand://open_from_hf?model=repo",
          "llmonhand://open_from_hf?model=org/repo/extra",
          "llmonhand://open_from_hf?model=-org/repo",
          "llmonhand://open_from_hf?model=org/repo.",

          "llmonhand://open_from_hf?model=org/repo.git",
          "llmonhand://open_from_hf?model=org/repo--name",
          "llmonhand://open_from_hf?model=org/repo..name",
        ];
        for (const url of invalid) {
          assert.equal(parseLlmOnHandDeepLink(url), null, url);
        }
    """)
    result = subprocess.run(
        ["node", "--experimental-strip-types", "--no-warnings", "--input-type=module"],
        input = script,
        cwd = tmp_path,
        capture_output = True,
        text = True,
        timeout = 30,
    )
    assert result.returncode == 0, f"stderr: {result.stderr}\nstdout: {result.stdout}"


def test_tauri_registers_only_the_llmonhand_scheme() -> None:
    cargo = tomllib.loads((TAURI / "Cargo.toml").read_text(encoding = "utf-8"))
    dependencies = cargo["dependencies"]
    assert "tauri-plugin-deep-link" in dependencies
    single_instance = dependencies["tauri-plugin-single-instance"]
    assert isinstance(single_instance, dict)
    assert "deep-link" in single_instance.get("features", [])

    config = json.loads((TAURI / "tauri.conf.json").read_text(encoding = "utf-8"))
    assert config["plugins"]["deep-link"]["desktop"]["schemes"] == ["llmonhand"]

    capabilities = json.loads((TAURI / "capabilities/default.json").read_text(encoding = "utf-8"))
    assert "deep-link:default" in capabilities["permissions"]
    assert "core:window:allow-unminimize" in capabilities["permissions"]

    main = (TAURI / "src/main.rs").read_text(encoding = "utf-8")
    assert main.index("tauri_plugin_single_instance::init") < main.index(
        "tauri_plugin_deep_link::init()"
    )
    assert "DeepLinkExt" in main
    assert "if let Err(error) = app.deep_link().register_all()" in main
    assert 'warn!("Failed to register deep-link handlers: {error}")' in main
    assert 'target_os = "linux"' in main
    desktop_template = TAURI / "linux/llmonhand.desktop"
    assert config["bundle"]["linux"]["deb"]["desktopTemplate"] == "./linux/llmonhand.desktop"
    desktop = desktop_template.read_text(encoding = "utf-8")
    assert "Exec={{exec}} %u" in desktop
    assert "MimeType=x-scheme-handler/llmonhand;" in desktop
