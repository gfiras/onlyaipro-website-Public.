import test from "node:test";
import assert from "node:assert/strict";
import { canEditRequestRequirements, canGenerateProposals, parsePositiveAmount, getClarifyingQuestions, estimateBlueprintQuote, getQuoteReadiness, hasPotentialSensitiveData } from "../lib/solution-architect.ts";

const completeBlueprint = {
  id: "blueprint-1",
  slug: "clinic-booking",
  tier: "starter",
  title: "Clinic booking",
  summary: "Appointment scheduling workflow",
  estimatedDaysMin: 2,
  estimatedDaysMax: 4,
  status: "verified",
  testStatus: "passed",
  lastTestedAt: new Date().toISOString(),
  componentsVerified: true,
  integrationsVerified: true,
  costs: [{
    name: "Scheduling platform",
    amount: 24,
    currency: "USD",
    interval: "month",
    verified: true,
    sourceUrl: "https://vendor.example/pricing"
  }],
  serviceFee: {
    name: "OnlyAiPro setup",
    amount: 120,
    currency: "USD",
    interval: "one_time",
    verified: true,
    sourceUrl: null,
    sourceRequired: false
  }
};

test("clinic intake asks domain-specific scoping questions in Arabic", () => {
  const result = getClarifyingQuestions({ description: "أريد نظاماً لتنظيم عيادة", locale: "ar" });
  assert.ok(result.some((question) => question.includes("المواعيد")));
  assert.ok(result.some((question) => question.includes("المرضى")));
  assert.equal(result.length, 5);
});

test("general intake asks about users, integrations, budget and compliance", () => {
  const result = getClarifyingQuestions({ description: "I need a booking platform", locale: "en" });
  assert.ok(result.some((question) => question.includes("budget")));
  assert.ok(result.some((question) => question.includes("systems")));
});

test("quote includes one-time and recurring amounts transparently", () => {
  const quote = estimateBlueprintQuote(completeBlueprint);
  assert.ok(quote);
  assert.equal(quote.oneTimeTotal, 120);
  assert.equal(quote.monthlyTotal, 24);
  assert.equal(quote.currency, "USD");
  assert.equal(quote.verified, true);
});

test("unverified or stale blueprint cannot produce a purchase-ready quote", () => {
  const stale = { ...completeBlueprint, lastTestedAt: "2020-01-01T00:00:00.000Z" };
  assert.equal(estimateBlueprintQuote(stale), null);
  assert.equal(getQuoteReadiness(stale).ready, false);
});

test("missing price source or integration verification blocks quote", () => {
  const missingSource = {
    ...completeBlueprint,
    costs: [{ ...completeBlueprint.costs[0], sourceUrl: null }]
  };
  const missingIntegration = { ...completeBlueprint, integrationsVerified: false };
  assert.equal(estimateBlueprintQuote(missingSource), null);
  assert.equal(getQuoteReadiness(missingIntegration).ready, false);
});

test("different currencies cannot be silently summed", () => {
  const mixed = {
    ...completeBlueprint,
    serviceFee: { ...completeBlueprint.serviceFee, currency: "EUR" }
  };
  assert.equal(estimateBlueprintQuote(mixed), null);
});

test("internal OnlyAiPro service fees do not require third-party vendor source URLs", () => {
  const quote = estimateBlueprintQuote(completeBlueprint);
  assert.ok(quote);
  assert.equal(quote.oneTimeTotal, 120);
});

test("future-dated blueprint verification cannot produce a quote", () => {
  const future = { ...completeBlueprint, lastTestedAt: new Date(Date.now() + 86400000).toISOString() };
  assert.equal(estimateBlueprintQuote(future), null);
});

test("obvious personal identifiers and API secrets are rejected from intake", () => {
  assert.equal(hasPotentialSensitiveData("Contact the patient at patient@example.com"), true);
  assert.equal(hasPotentialSensitiveData("api_key=sk-1234567890abcdefghijklmnop"), true);
  assert.equal(hasPotentialSensitiveData("password: my-super-secret-password"), true);
  assert.equal(hasPotentialSensitiveData("GitHub token ghp_123456789012345678901234567890123456"), true);
  assert.equal(hasPotentialSensitiveData("Contact phone: +216 22 123 456"), true);
  assert.equal(hasPotentialSensitiveData("رقم الهاتف: +216 22 123 456"), true);
  assert.equal(hasPotentialSensitiveData("Build a clinic appointment workflow without patient data"), false);
});


test("request edits are blocked after preview, selection, execution, delivery and archiving", () => {
  for (const status of ["proposed", "preview", "selected", "in_progress", "delivered", "archived"]) {
    assert.equal(canEditRequestRequirements(status), false, `${status} must be immutable through intake`);
  }
  for (const status of ["intake", "clarifying"]) {
    assert.equal(canEditRequestRequirements(status), true, `${status} can accept requirement changes`);
  }
});

test("proposal generation is limited to intake and clarification states", () => {
  for (const status of ["preview", "proposed", "selected", "in_progress", "delivered", "archived"]) {
    assert.equal(canGenerateProposals(status), false, `${status} must not be repriced`);
  }
  assert.equal(canGenerateProposals("intake"), true);
  assert.equal(canGenerateProposals("clarifying"), true);
});


test("paid vendor prices must be explicit positive finite amounts", () => {
  assert.equal(parsePositiveAmount(null), null);
  assert.equal(parsePositiveAmount(undefined), null);
  assert.equal(parsePositiveAmount(""), null);
  assert.equal(parsePositiveAmount("   "), null);
  assert.equal(parsePositiveAmount(0), null);
  assert.equal(parsePositiveAmount("0"), null);
  assert.equal(parsePositiveAmount(-1), null);
  assert.equal(parsePositiveAmount("not-a-price"), null);
  assert.equal(parsePositiveAmount("19.99"), 19.99);
  assert.equal(parsePositiveAmount(24), 24);
});
