// SPDX-License-Identifier: AGPL-3.0-only
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const config = JSON.parse(read("tauri.conf.json"));
const capabilities = JSON.parse(read("capabilities/default.json"));

test("the app, Linux launcher and web client register the same deep link", () => {
  assert.equal(config.productName, "llmOnHand");
  assert.equal(config.identifier, "ai.llmonhand.studio");
  const { schemes } = config.plugins["deep-link"].desktop;
  assert.deepEqual(schemes, ["llmonhand"]);
  assert.ok(read(config.bundle.linux.deb.desktopTemplate).includes(`x-scheme-handler/${schemes[0]};`));
  assert.ok(read("../frontend/src/features/deep-links/parse-deep-link.ts").includes(`"${schemes[0]}:"`));
});

test("all native targets have icons and ship without installation scripts or updater permissions", () => {
  for (const file of ["tauri.conf.json", "tauri.linux.conf.json", "tauri.macos.conf.json"]) {
    const { bundle, plugins, app } = JSON.parse(read(file));
    assert.equal(plugins?.updater, undefined);
    assert.equal(bundle.resources, undefined);
    assert.ok(!bundle.createUpdaterArtifacts);
    assert.ok(bundle.icon.length > 0);
    for (const icon of bundle.icon) assert.ok(existsSync(new URL(icon, import.meta.url)), icon);
    for (const window of app?.windows ?? []) assert.equal(window.title, config.productName);
  }
  assert.deepEqual(capabilities.webviews, ["main"]);
  assert.doesNotMatch(JSON.stringify(capabilities), /updater:/);
  assert.doesNotMatch(read("Cargo.toml"), /tauri-plugin-updater|elevated-command/);
  assert.doesNotMatch(read("src/main.rs"), /tauri_plugin_updater|debian_update/);
});

test("the shell and Python server agree on identity, ownership and the Windows runtime lock", () => {
  const server = read("../backend/main.py");
  const owner = read("src/desktop_backend_owner.rs");
  const service = `"${config.productName} UI Backend"`;
  for (const value of [service, '"LLMONHAND_STUDIO_DESKTOP_OWNER_TOKEN"', '"LLMONHAND_STUDIO_DESKTOP_OWNER_KIND"']) {
    assert.ok(server.includes(value) && owner.includes(value), value);
  }
  const gate = read("../../llmonhand_cli/_studio_runtime_gate.py");
  const process = read("src/process.rs");
  const mutexes = [...gate.matchAll(/^_\w*MUTEX_PREFIX = ("[^"]+")/gm)].map((match) => match[1]);
  assert.equal(mutexes.length, 2);
  for (const mutex of mutexes) assert.ok(process.includes(mutex), mutex);
});
