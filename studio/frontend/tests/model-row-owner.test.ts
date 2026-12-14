// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyMetaToken,
  isLlmOnHandOwner,
  parseMetaTokens,
  splitRepoLabel,
} from "../src/features/model-picker/components/model-selector/row-meta.ts";

test("rows hide the prefix of the curated publisher", () => {
  assert.equal(
    isLlmOnHandOwner(splitRepoLabel("unsloth/gemma-4-26b").owner),
    true,
  );
  assert.equal(isLlmOnHandOwner("Unsloth"), true);
  assert.equal(isLlmOnHandOwner("unslothai"), true);
});

test("other owners keep their prefix", () => {
  assert.equal(isLlmOnHandOwner(splitRepoLabel("Qwen/Qwen3-8B").owner), false);
  assert.equal(isLlmOnHandOwner("unsloth-community"), false);
  assert.equal(isLlmOnHandOwner(splitRepoLabel("gemma-4-26b").owner), false);
});

test("a sub-billion param count is a param chip, not text beside the name's own", () => {
  const meta = parseMetaTokens("600.0M · GGUF");
  assert.deepEqual(meta.texts, []);
  assert.equal(meta.param, "600.0M");
  assert.deepEqual(classifyMetaToken("600.0M"), { kind: "param", label: "600.0M" });
  assert.deepEqual(classifyMetaToken("0.6B"), { kind: "param", label: "0.6B" });
  // A context length is never read as params.
  assert.equal(classifyMetaToken("128K")?.kind, "text");
});
