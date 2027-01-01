import test from "node:test";
import assert from "node:assert/strict";
import { buildConceptPreview, validateConceptPreview } from "../lib/concept-preview.ts";

const input = {
  title: "Clinic appointment workflow",
  summary: "A concept for booking and managing appointments.",
  locale: "en",
  scope: [
    { role: "booking", integration_method: "manual" },
    { role: "appointment", integration_method: "manual" },
    { role: "notification", integration_method: "manual" }
  ],
  lineItems: [
    { title: "Scheduling service", provider_name: "Example provider", amount: 0, currency: "USD", billing_interval: "month" },
    { title: "Implementation", provider_name: "OnlyAiPro", amount: 100, currency: "USD", billing_interval: "one_time" }
  ]
};

test("builds a localized, bounded concept preview from structured scope", () => {
  const preview = buildConceptPreview(input);
  assert.ok(preview);
  assert.equal(preview.kind, "concept");
  assert.equal(preview.steps.length, 3);
  assert.equal(preview.steps[0].title, "Appointment booking");
  assert.match(preview.disclaimer, /not a deployed application/);
  assert.equal(preview.costs[0].amount, 0);
});

test("supports Arabic and French preview copy", () => {
  const ar = buildConceptPreview({ ...input, locale: "ar" });
  const fr = buildConceptPreview({ ...input, locale: "fr" });
  assert.ok(ar);
  assert.ok(fr);
  assert.match(ar.disclaimer, /ليست تطبيقاً/);
  assert.match(fr.disclaimer, /application déployée/);
});

test("rejects missing scope, malformed roles, and unbounded payloads", () => {
  assert.equal(buildConceptPreview({ ...input, scope: [] }), null);
  assert.equal(buildConceptPreview({ ...input, scope: [{ role: "<script>" }] }), null);
  assert.equal(buildConceptPreview({ ...input, scope: Array.from({ length: 13 }, () => ({ role: "booking" })) }), null);
});

test("rejects malformed cost rows rather than silently changing currency or interval", () => {
  assert.equal(buildConceptPreview({
    ...input,
    lineItems: [{ title: "Price", amount: "unknown", currency: "USD", billing_interval: "month" }]
  }), null);
  assert.equal(buildConceptPreview({
    ...input,
    lineItems: [{ title: "Price", amount: 10, currency: "US", billing_interval: "month" }]
  }), null);
  assert.equal(buildConceptPreview({
    ...input,
    lineItems: [{ title: "Price", amount: 10, currency: "USD", billing_interval: "weekly" }]
  }), null);
});

test("marks only a complete concept render report as passed and discloses its limitations", () => {
  const preview = buildConceptPreview(input);
  assert.ok(preview);
  const report = validateConceptPreview(preview);
  assert.equal(report.result, "passed");
  assert.equal(report.test_type, "concept_preview_structure");
  assert.equal(report.checks.every((check) => check.passed), true);
  assert.equal(preview.limitations.length >= 3, true);
});
