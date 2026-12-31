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
