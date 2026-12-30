import test from "node:test";
import assert from "node:assert/strict";
import { scoreCandidate } from "../lib/recommendations.ts";

const completeCandidate = {
  id: "tool-1",
  slug: "sample-tool",
  website_url: "https://example.com",
  verification: "verified",
  name: "Sample Tool",
  tagline: "A verified sample",
  description: "A tool with documented capabilities",
  categories: ["coding-development"],
  tasks: ["write-code"],
  languages: ["en"],
  pricing: ["free"],
  easeOfUseEvidence: true,
  featureEvidence: true,
  availabilityVerified: true,
  lastVerifiedAt: new Date().toISOString()
};

test("recommendation scoring totals 100 when all evidence dimensions match", () => {
  const result = scoreCandidate(completeCandidate, {
    task: "write-code",
    category: "coding-development",
    language: "en",
    pricing: "free"
  });
  assert.equal(result.score, 100);
  assert.deepEqual(result.parts, {
    task_fit: 30,
    budget_fit: 20,
    language_fit: 15,
    ease_of_use: 10,
    quality_and_evidence: 10,
    availability: 10,
    data_freshness: 5
  });
});

test("unverified freshness receives no freshness points", () => {
  const result = scoreCandidate(
    { ...completeCandidate, lastVerifiedAt: null },
    { task: "write-code" }
  );
  assert.equal(result.parts.data_freshness, 0);
});

test("unknown pricing and language do not earn matching preference points", () => {
  const result = scoreCandidate(
    { ...completeCandidate, pricing: [], languages: [] },
    { pricing: "free", language: "en" }
  );
  assert.equal(result.parts.budget_fit, 0);
  assert.equal(result.parts.language_fit, 0);
});

test("hard task eligibility rejects tools with no task or text match", async () => {
  const { calculateTaskFit } = await import("../lib/recommendations.ts");
  const result = calculateTaskFit("translate a contract", ["Create presentations", "Pitch decks"], "slides and visual storytelling");
  assert.equal(result.eligible, false);
  assert.equal(result.score, 0);
});

test("task taxonomy synonyms can produce a full task-fit score", async () => {
  const { calculateTaskFit } = await import("../lib/recommendations.ts");
  const result = calculateTaskFit("make a pitch deck", ["Create presentations", "pitch decks"], "presentation software");
  assert.equal(result.eligible, true);
  assert.equal(result.score, 30);
});
