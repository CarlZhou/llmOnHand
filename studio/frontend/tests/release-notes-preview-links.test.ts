// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

import assert from "node:assert/strict";
import test from "node:test";

import { registerBundlerResolver } from "./helpers/kit.ts";

registerBundlerResolver();

const { releaseNotesPreview } = await import(
  "../src/lib/release-notes-preview.ts"
);

function linkedText(markdown: string, limit?: number) {
  return releaseNotesPreview(markdown, limit).items.map((item) => ({
    lead: item.lead,
    rest: item.rest,
    links: item.links.map((link) => ({
      part: link.part,
      text: item[link.part].slice(link.start, link.end),
      href: link.href,
    })),
  }));
}

test("a web link in a bullet keeps its destination for the collapsed card", () => {
  const items = linkedText(
    "- **Qwen3.8-Flash-Next** Dynamic V3.1 - 10-15% extra accuracy [Guide](https://github.com/CarlZhou/llmOnHand#readme)\n- Glass theme improvements",
  );
  assert.deepEqual(items[0], {
    lead: "Qwen3.8-Flash-Next Dynamic V3.1 - 10-15% extra accuracy Guide",
    rest: "",
    links: [
      {
        part: "lead",
        text: "Guide",
        href: "https://github.com/CarlZhou/llmOnHand#readme",
      },
    ],
  });
  assert.deepEqual(items[1]?.links, []);
});

test("links across a bullet's lines stay in order", () => {
  const [item] = linkedText(
    "- Faster loads. See [**the docs**](https://github.com/CarlZhou/llmOnHand#readme)\n  and [#123](https://github.com/CarlZhou/llmOnHand/pull/123)",
  );
  assert.equal(item?.rest, "See the docs and #123");
  assert.deepEqual(item?.links, [
    { part: "rest", text: "the docs", href: "https://github.com/CarlZhou/llmOnHand#readme" },
    {
      part: "rest",
      text: "#123",
      href: "https://github.com/CarlZhou/llmOnHand/pull/123",
    },
  ]);
});

test("the link is the linked words, not an earlier match of its text", () => {
  const spans = releaseNotesPreview(
    [
      "- Studio now runs everywhere. Read more [here](https://github.com/CarlZhou/llmOnHand#readme)",
      "- Guide mode is faster: read the [guide](https://github.com/CarlZhou/llmOnHand#readme)",
      "- [Docs](https://github.com/CarlZhou/llmOnHand#readme) and more [Docs](https://github.com/CarlZhou/llmOnHand#readme)",
    ].join("\n"),
  ).items.map((item) =>
    item.links.map(({ part, start, end }) => [part, start, end]),
  );
  assert.deepEqual(spans, [
    [["rest", 10, 14]],
    [["lead", 31, 36]],
    [
      ["lead", 0, 4],
      ["lead", 14, 18],
    ],
  ]);
});

test("links keep the summary text and drop when clipped", () => {
  const long = `- ${"word ".repeat(22)}and the [docs](https://github.com/CarlZhou/llmOnHand#readme)`;
  const [item] = linkedText(long);
  assert.ok(item?.lead.endsWith("..."));
  assert.deepEqual(item?.links, []);

  const [emphasis] = linkedText(
    "- **[Bold link](https://github.com/CarlZhou/llmOnHand#readme)** and _[ spaced ](https://github.com/CarlZhou/llmOnHand#readme)_ here",
  );
  assert.equal(emphasis?.lead, "Bold link and _ spaced _ here");
  assert.deepEqual(
    emphasis?.links.map((l) => l.text),
    ["Bold link", "spaced"],
  );
});

test("destinations decode character references and keep their own link", () => {
  const [entity, hidden] = linkedText(
    [
      "- [Guide](https://example.com/?a=1&amp;b=2&#x26;c=3) now",
      '- <span title="[hidden](https://a.test)">Model</span> [Guide](https://b.test)',
    ].join("\n"),
  );
  assert.deepEqual(entity?.links, [
    { part: "lead", text: "Guide", href: "https://example.com/?a=1&b=2&c=3" },
  ]);
  assert.equal(hidden?.lead, "Model Guide");
  assert.deepEqual(hidden?.links, [
    { part: "lead", text: "Guide", href: "https://b.test" },
  ]);
});

test("a link the lead split cuts through stays clickable on both sides", () => {
  const [item] = linkedText(
    "- [Faster inference. Read the guide](https://example.com/guide) today",
  );
  assert.equal(item?.lead, "Faster inference.");
  assert.deepEqual(item?.links, [
    {
      part: "lead",
      text: "Faster inference.",
      href: "https://example.com/guide",
    },
    { part: "rest", text: "Read the guide", href: "https://example.com/guide" },
  ]);
});

test("prose fallback keeps its links", () => {
  const [intro, links] = linkedText(
    "Muse Glimmer is out.\n\n[Run Muse Glimmer](https://github.com/CarlZhou/llmOnHand#readme)\n[Fine-tune it](https://github.com/CarlZhou/llmOnHand#readme)",
  );
  assert.deepEqual(intro?.links, []);
  assert.deepEqual(links?.links, [
    {
      part: "lead",
      text: "Run Muse Glimmer",
      href: "https://github.com/CarlZhou/llmOnHand#readme",
    },
    {
      part: "lead",
      text: "Fine-tune it",
      href: "https://github.com/CarlZhou/llmOnHand#readme",
    },
  ]);
});

test("only plain http and https links become clickable", () => {
  const items = linkedText(
    [
      "- Run [this](javascript:alert(1)) now",
      "- Mail [us](mailto:a@b.c) today",
      "- Read [notes](/docs/notes) here",
      '- Open [page](https://github.com/CarlZhou/llmOnHand#readme "Title") later',
      "- Code `[x](https://github.com/CarlZhou/llmOnHand#readme)` stays code",
      "- Escaped \\[y](https://github.com/CarlZhou/llmOnHand#readme) stays text",
      "- Image ![logo](https://github.com/CarlZhou/llmOnHand#readme) hidden",
      "- Escaped [dest](https://github.com/CarlZhou/llmOnHand#readme\\_b) stays text",
      "- Backslash [path](https://github.com/CarlZhou/llmOnHand#readme\\alpha.md) stays text",
      "- Encoded [path](https://github.com/CarlZhou/llmOnHand#readme&#92;alpha.md) stays text",
    ].join("\n"),
    10,
  );
  for (const item of items) {
    assert.deepEqual(item.links, [], item.lead);
  }
});
