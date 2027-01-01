import test from "node:test";
import assert from "node:assert/strict";
import { parseRecentIntegrationTestDate } from "../lib/integration-verification.ts";

const now = Date.parse("2027-01-01T12:00:00.000Z");

test("accepts a recent manual test date and normalizes it to UTC", () => {
  assert.equal(
    parseRecentIntegrationTestDate("2026-12-31", now),
    "2026-12-31T00:00:00.000Z"
  );
});

test("rejects missing, malformed and impossible calendar dates", () => {
  assert.equal(parseRecentIntegrationTestDate(null, now), null);
  assert.equal(parseRecentIntegrationTestDate("yesterday", now), null);
  assert.equal(parseRecentIntegrationTestDate("2026-02-30", now), null);
  assert.equal(parseRecentIntegrationTestDate("2026-1-01", now), null);
});

test("rejects future and stale test dates", () => {
  assert.equal(parseRecentIntegrationTestDate("2027-01-02", now), null);
  assert.equal(parseRecentIntegrationTestDate("2026-09-30", now), null);
});
