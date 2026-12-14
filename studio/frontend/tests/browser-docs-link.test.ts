// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import assert from "node:assert/strict";
import test from "node:test";

import { readSrc } from "./helpers/kit.ts";

test("Settings > Browser > Browser use links to its docs page in a new tab", () => {
  const settings = readSrc("features/settings/tabs/browser-agent-settings.tsx");
  assert.match(settings, /BROWSER_USE_DOCS_URL = "https:\/\/github\.com\/CarlZhou\/llmOnHand#readme"/);
  const tab = readSrc("features/settings/tabs/browser-tab.tsx");
  assert.match(tab, /href=\{BROWSER_USE_DOCS_URL\}\s+target="_blank"\s+rel="noopener noreferrer"/);
});

test("native and proxied new tabs suggest the project once and share its hide preference", () => {
  const page = readSrc("features/browser/new-tab-page.tsx");
  assert.equal(page.match(/url: "https:\/\/github\.com\/CarlZhou\/llmOnHand"/g)?.length, 1);
  assert.match(page, /const PROXIED_SITES = KNOWN_SITES;/);
  assert.match(page, /if \(!hosts\.has\(siteKey\(site\.url\)\)\) sites\.push\(site\)/);
  assert.match(page, /\.filter\(\(site\) => !off\.has\(siteKey\(site\.url\)\)\)/);
  assert.match(page, /hideSuggestion\(siteKey\(site\.url\)\)/);
});

test("a link to a local address never opens in the panel, which only shows local pages typed there", () => {
  const index = readSrc("features/browser/index.ts");
  const body = index.slice(index.indexOf("export function openUrlInBrowser("), index.indexOf("export function openUrlInBrowserPanel("));
  assert.match(body, /if \(isLoopbackUrl\(url\)\) return false;\s+useBrowserStore\.getState\(\)\.openUrl\(url\);/);
});
