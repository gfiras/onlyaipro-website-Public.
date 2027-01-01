import test from "node:test";
import assert from "node:assert/strict";
import {
  hasCurrentBlueprintDependencies,
  hasAdminRole,
  isFreshEvidence
} from "../lib/blueprint-evidence.ts";

const now = Date.parse("2027-01-01T12:00:00.000Z");
const components = [{ tool_id: "tool-a", integration_id: "integration-a" }];
const tools = [{ id: "tool-a", status: "published", verification: "verified" }];
const integrations = [{
  id: "integration-a",
  tool_id: "tool-a",
  status: "verified",
  test_evidence_url: "https://example.com/evidence",
  last_tested_at: "2026-12-15T12:00:00.000Z"
}];

test("evidence freshness accepts current timestamps up to 90 days old", () => {
  assert.equal(isFreshEvidence("2026-12-15T12:00:00.000Z", now), true);
  assert.equal(isFreshEvidence("2026-10-03T12:00:00.000Z", now), true);
});

test("evidence freshness rejects missing, malformed, stale, and future timestamps", () => {
  assert.equal(isFreshEvidence(null, now), false);
  assert.equal(isFreshEvidence(undefined, now), false);
  assert.equal(isFreshEvidence("not-a-date", now), false);
  assert.equal(isFreshEvidence("2026-10-02T11:59:59.999Z", now), false);
  assert.equal(isFreshEvidence("2027-01-01T12:00:00.001Z", now), false);
});

test("blueprint dependencies pass only when every linked tool and integration remains current", () => {
  assert.equal(hasCurrentBlueprintDependencies(components, tools, integrations, now), true);
});

test("blueprint dependency validation fails closed for missing or unverified tools", () => {
  assert.equal(hasCurrentBlueprintDependencies(components, [], integrations, now), false);
  assert.equal(hasCurrentBlueprintDependencies(components, [
    { ...tools[0], status: "draft" }
  ], integrations, now), false);
  assert.equal(hasCurrentBlueprintDependencies(components, [
    { ...tools[0], verification: "unverified" }
  ], integrations, now), false);
});

test("blueprint dependency validation rejects retired, mismatched, or stale integrations", () => {
  assert.equal(hasCurrentBlueprintDependencies(components, tools, [
    { ...integrations[0], status: "retired" }
  ], now), false);
  assert.equal(hasCurrentBlueprintDependencies(components, tools, [
    { ...integrations[0], tool_id: "tool-other" }
  ], now), false);
  assert.equal(hasCurrentBlueprintDependencies(components, tools, [
    { ...integrations[0], last_tested_at: "2026-10-02T11:59:59.999Z" }
  ], now), false);
  assert.equal(hasCurrentBlueprintDependencies(components, tools, [
    { ...integrations[0], test_evidence_url: null }
  ], now), false);
});

test("blueprint dependency validation rejects empty component sets", () => {
  assert.equal(hasCurrentBlueprintDependencies([], tools, integrations, now), false);
});

test("admin authorization accepts only the exact admin app_metadata claim", () => {
  assert.equal(hasAdminRole({ role: "admin" }), true);
  assert.equal(hasAdminRole({ role: "Admin" }), false);
  assert.equal(hasAdminRole({ role: "user" }), false);
  assert.equal(hasAdminRole({}), false);
  assert.equal(hasAdminRole(null), false);
  assert.equal(hasAdminRole(["admin"]), false);
  assert.equal(hasAdminRole("admin"), false);
});
