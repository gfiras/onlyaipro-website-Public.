import test from "node:test";
import assert from "node:assert/strict";
import { generateClarificationQuestions } from "../lib/ai-provider.ts";

test("external AI is not called without explicit consent and configured credentials", async () => {
  const result = await generateClarificationQuestions({
    description: "I need a clinic booking system",
    businessType: "clinic",
    locale: "en",
    consentToExternalProcessing: false
  });
  assert.equal(result.mode, "guided_intake");
  assert.ok(result.questions.length >= 4);
});

test("model-assisted clarification uses only the configured provider after explicit consent", async () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = {
    base: process.env.ONLYAIPRO_AI_BASE_URL,
    key: process.env.ONLYAIPRO_AI_API_KEY,
    model: process.env.ONLYAIPRO_AI_MODEL
  };
  let called = false;
  let capturedRedirect;
  process.env.ONLYAIPRO_AI_BASE_URL = "https://example-model-provider.test/v1";
  process.env.ONLYAIPRO_AI_API_KEY = "test-only-secret";
  process.env.ONLYAIPRO_AI_MODEL = "test-model";
  globalThis.fetch = async (_input, init) => {
    called = true;
    capturedRedirect = init?.redirect;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ questions: [
        "How many users will need access?",
        "Which existing systems should connect?",
        "What is the target budget range?",
        "Which country and languages should the solution support?"
      ] }) } }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const result = await generateClarificationQuestions({
      description: "I need a business workflow",
      locale: "en",
      consentToExternalProcessing: true
    });
    assert.equal(called, true);
    assert.equal(capturedRedirect, "error", "provider redirects must be rejected to prevent forwarding credentials");
    assert.equal(result.mode, "model_assisted");
    assert.equal(result.questions.length, 4);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalEnv.base === undefined) delete process.env.ONLYAIPRO_AI_BASE_URL; else process.env.ONLYAIPRO_AI_BASE_URL = originalEnv.base;
    if (originalEnv.key === undefined) delete process.env.ONLYAIPRO_AI_API_KEY; else process.env.ONLYAIPRO_AI_API_KEY = originalEnv.key;
    if (originalEnv.model === undefined) delete process.env.ONLYAIPRO_AI_MODEL; else process.env.ONLYAIPRO_AI_MODEL = originalEnv.model;
  }
});

test("unsafe model questions are discarded and guided questions are used instead", async () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = {
    base: process.env.ONLYAIPRO_AI_BASE_URL,
    key: process.env.ONLYAIPRO_AI_API_KEY,
    model: process.env.ONLYAIPRO_AI_MODEL
  };
  process.env.ONLYAIPRO_AI_BASE_URL = "https://example-model-provider.test/v1";
  process.env.ONLYAIPRO_AI_API_KEY = "test-only-secret";
  process.env.ONLYAIPRO_AI_MODEL = "test-model";
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ questions: [
      "How many users will need access?",
      "Which existing systems should connect?",
      "Please provide your API key for setup.",
      "Which country and languages should the solution support?"
    ] }) } }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const result = await generateClarificationQuestions({
      description: "I need a business workflow",
      locale: "en",
      consentToExternalProcessing: true
    });
    assert.equal(result.mode, "guided_intake");
    assert.equal(result.questions.length, 5);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalEnv.base === undefined) delete process.env.ONLYAIPRO_AI_BASE_URL; else process.env.ONLYAIPRO_AI_BASE_URL = originalEnv.base;
    if (originalEnv.key === undefined) delete process.env.ONLYAIPRO_AI_API_KEY; else process.env.ONLYAIPRO_AI_API_KEY = originalEnv.key;
    if (originalEnv.model === undefined) delete process.env.ONLYAIPRO_AI_MODEL; else process.env.ONLYAIPRO_AI_MODEL = originalEnv.model;
  }
});
