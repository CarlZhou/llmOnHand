// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

// Links to github.com/CarlZhou/llmOnHand open without the external-link warning; every other site still asks.

import assert from "node:assert/strict";
import test from "node:test";

import { readSrc, registerStoreStubResolver } from "./helpers/kit.ts";

registerStoreStubResolver();

const { isLlmOnHandSiteUrl } = await import(
  "../src/features/hub/stores/external-link-confirm.ts"
);

test("the HTTPS project page and README can open directly", () => {
  for (const url of [
    "https://github.com/CarlZhou/llmOnHand",
    "https://github.com/CarlZhou/llmOnHand#readme",
    "https://GITHUB.COM/carlzhou/llmonhand/",
  ]) {
    assert.equal(isLlmOnHandSiteUrl(url), true, url);
  }
});

test("other projects, untrusted paths and look-alikes still get the warning", () => {
  for (const url of [
    "https://github.com.evil.example/CarlZhou/llmOnHand",
    "https://github.com/CarlZhou/llmOnHand-evil",
    "https://github.com/other/llmOnHand",
    "https://github.com/CarlZhou/llmOnHand/issues/1",
    "https://github.com:444/CarlZhou/llmOnHand",
    "https://example.org@github.com/CarlZhou/llmOnHand",
    "http://github.com/CarlZhou/llmOnHand",
    "https://evil.example/github.com/CarlZhou/llmOnHand",
    "https://notgithub.com/CarlZhou/llmOnHand/",
    "javascript:alert('github.com/CarlZhou/llmOnHand')",
    "mailto:hi@github.com/CarlZhou/llmOnHand",
    "not a url",
  ]) {
    assert.equal(isLlmOnHandSiteUrl(url), false, url);
  }
});

test("the trusted path opens through openLink, the rest through the dialog", () => {
  const store = readSrc("features/hub/stores/external-link-confirm.ts");
  assert.match(store, /if \(isLlmOnHandSiteUrl\(trimmed\) \|\| isTrustedLinkHost\(trimmed\)\) \{\s*return openLink\(trimmed\);\s*\}\s*useExternalLinkConfirm\.getState\(\)\.request\(trimmed\);/);
});
