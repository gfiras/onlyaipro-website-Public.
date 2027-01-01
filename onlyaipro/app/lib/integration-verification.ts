const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TEST_AGE_MS = 90 * DAY_MS;

/**
 * Parse a manually recorded integration test date.
 * The date must be an ISO calendar date, not future-dated, and no older than
 * the same 90-day freshness window used by Solution Studio quote readiness.
 */
export function parseRecentIntegrationTestDate(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) return null;
  const normalized = new Date(timestamp).toISOString().slice(0, 10);
  if (normalized !== value) return null;
  if (timestamp > now || now - timestamp > MAX_TEST_AGE_MS) return null;
  return new Date(timestamp).toISOString();
}
