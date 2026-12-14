// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.
import assert from "node:assert/strict";
import test from "node:test";
import { classifyLlmOnHandSupport } from "../src/features/hub/lib/llmonhand-support.ts";
import type { EngineStatus } from "../src/features/model-picker/api/engines.ts";
import { registerStoreStubResolver } from "./helpers/kit.ts";

registerStoreStubResolver();
const { vllmHostSupported } = await import("../src/features/model-picker/api/engines.ts");

// #11728: status stays "unsupported" (Default engine, training); supportedIn "vllm" only relabels the hub.
const NVFP4 = {
  modelId: "unsloth/Qwen3.8-27B-NVFP4",
  tags: ["safetensors", "qwen3_5", "llmonhand", "compressed-tensors"],
  quantMethod: "compressed-tensors",
  deviceType: "cuda",
};

test("without vLLM every caller sees exactly what it saw before", () => {
  for (const vllmAvailable of [undefined, false]) {
    assert.deepEqual(classifyLlmOnHandSupport({ ...NVFP4, vllmAvailable }), {
      status: "unsupported",
      reason: "Detected compressed-tensors quantization.",
    });
    assert.deepEqual(
      classifyLlmOnHandSupport({ modelId: "TheBloke/Llama-2-7B-AWQ", tags: ["awq"], deviceType: "cuda", vllmAvailable }),
      { status: "unsupported", reason: "Detected AWQ quantization." },
    );
  }
});

test("with vLLM, compressed-tensors, AWQ and GPTQ are marked as vLLM-runnable", () => {
  assert.deepEqual(classifyLlmOnHandSupport({ ...NVFP4, vllmAvailable: true }), {
    status: "unsupported",
    reason: "Detected compressed-tensors quantization.",
    supportedIn: "vllm",
  });
  for (const pipelineTag of ["text-generation", "image-text-to-text"]) {
    assert.equal(classifyLlmOnHandSupport({ ...NVFP4, pipelineTag, vllmAvailable: true }).supportedIn, "vllm", pipelineTag);
  }
  for (const quantMethod of ["awq", "GPTQ", " compressed-tensors "]) {
    const support = classifyLlmOnHandSupport({ modelId: "owner/model", quantMethod, deviceType: "cuda", vllmAvailable: true });
    assert.equal(support.status, "unsupported");
    assert.equal(support.supportedIn, "vllm", quantMethod);
  }
  for (const input of [
    { modelId: "owner/model", tags: ["gptq"] },
    { modelId: "owner/model", tags: ["auto-gptq"] },
    { modelId: "TheBloke/Llama-2-7B-AWQ" },
  ]) {
    assert.equal(classifyLlmOnHandSupport({ ...input, deviceType: "cuda", vllmAvailable: true }).supportedIn, "vllm");
  }
});

test("vLLM does not excuse any other reason a model cannot run in chat", () => {
  for (const quantMethod of ["hqq", "exl2", "aqlm", "quark"]) {
    assert.equal(
      classifyLlmOnHandSupport({ modelId: "owner/model", quantMethod, deviceType: "cuda", vllmAvailable: true }).supportedIn,
      undefined,
      quantMethod,
    );
  }
  for (const extra of [
    { pipelineTag: "text-to-image" },
    { pipelineTag: "automatic-speech-recognition" },
    { pipelineTag: "text-to-speech" },
    { pipelineTag: "feature-extraction" },
    { pipelineTag: "sentence-similarity" },
    { pipelineTag: "text-classification" },
    { tags: ["onnx"] },
    { tags: ["diffusers"] },
    { modelId: "owner/model-exl2" },
  ]) {
    assert.deepEqual(
      classifyLlmOnHandSupport({ ...NVFP4, ...extra, vllmAvailable: true }),
      classifyLlmOnHandSupport({ ...NVFP4, ...extra }),
      JSON.stringify(extra),
    );
  }
  assert.deepEqual(
    classifyLlmOnHandSupport({ modelId: "unsloth/Qwen3.8-27B-GGUF", tags: ["gguf"], quantMethod: "compressed-tensors", deviceType: "cuda", vllmAvailable: true }),
    { status: "supported", reason: null },
  );
  assert.deepEqual(
    classifyLlmOnHandSupport({ modelId: "unsloth/Qwen3.8-27B", tags: ["safetensors"], deviceType: "cuda", vllmAvailable: true }),
    { status: "supported", reason: null },
  );
});

function engine(overrides: Partial<EngineStatus>): EngineStatus {
  return {
    engine: "vllm",
    version: "0.30.0",
    installed_version: null,
    installed: false,
    in_use: false,
    current: false,
    can_rollback: false,
    unsupported_reason: null,
    job: { state: "idle", phase: null, message: "" },
    ...overrides,
  };
}

test("a host counts once the backend says vLLM can run there, installed or not", () => {
  assert.equal(vllmHostSupported([engine({})]), true);
  assert.equal(vllmHostSupported([engine({ installed: true, installed_version: "0.30.0", current: true })]), true);
  assert.equal(vllmHostSupported([engine({ unsupported_reason: "Checking for a supported NVIDIA GPU." })]), false);
  assert.equal(vllmHostSupported([engine({ unsupported_reason: "Managed engines currently require Linux x86_64 or Windows x64." })]), false);
  assert.equal(vllmHostSupported([engine({ engine: "sglang" })]), false);
  assert.equal(vllmHostSupported([]), false);
});

test("the vLLM label for AWQ / GPTQ tags does not depend on tag order or GGUF names", () => {
  for (const tags of [["awq", "mlx"], ["mlx", "awq"], ["gptq", "onnx"]]) {
    assert.deepEqual(
      classifyLlmOnHandSupport({ modelId: "owner/model", tags, deviceType: "cuda", vllmAvailable: true }),
      classifyLlmOnHandSupport({ modelId: "owner/model", tags, deviceType: "cuda" }),
      JSON.stringify(tags),
    );
  }
  assert.equal(
    classifyLlmOnHandSupport({ modelId: "owner/Llama-3-8B-AWQ-GGUF", deviceType: "cuda", vllmAvailable: true }).supportedIn,
    undefined,
  );
});

test("FBGEMM FP8 runs on vLLM only; plain fp8 and ModelOpt stay on the Default engine", () => {
  const fbgemm = { modelId: "meta-llama/Llama-3.1-8B-FP8", tags: ["fbgemm"], quantMethod: "fbgemm_fp8", deviceType: "cuda" };
  assert.equal(
    classifyLlmOnHandSupport({ modelId: "nvidia/Llama-3.1-8B-Instruct-FP8", quantMethod: "modelopt", deviceType: "cuda" }).status,
    "supported",
  );
  for (const row of [fbgemm]) {
    assert.equal(classifyLlmOnHandSupport({ ...row, vllmAvailable: true }).supportedIn, "vllm", row.quantMethod);
    assert.equal(
      classifyLlmOnHandSupport({ ...row, vllmAvailable: true, vllmPlatform: "rocm" }).supportedIn,
      undefined,
      row.quantMethod,
    );
  }
  assert.equal(
    classifyLlmOnHandSupport({ modelId: "Qwen/Qwen3-8B-FP8", quantMethod: "fp8", deviceType: "cuda" }).status,
    "supported",
  );
});
