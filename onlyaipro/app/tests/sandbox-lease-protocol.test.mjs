import test from "node:test";
import assert from "node:assert/strict";
import { claimDueJobs, ownsLiveLease } from "../lib/sandbox-runtime/lease-protocol.ts";

const now = new Date("2027-01-02T12:00:00.000Z");
const dueJob = (id, overrides = {}) => ({
  id,
  state: "expired_pending_cleanup",
  expiresAt: "2027-01-02T11:00:00.000Z",
  nextAttemptAt: "2027-01-02T11:30:00.000Z",
  leaseOwner: null,
  leaseUntil: null,
  attemptCount: 0,
  ...overrides
});
const options = (overrides = {}) => ({
  now,
  batchSize: 25,
  leaseDurationMs: 60_000,
  createLeaseToken: (id) => `test-lease-token-${id}-000000`,
  ...overrides
});

test("claims due jobs only and never exceeds the configured batch", () => {
  const jobs = Array.from({ length: 30 }, (_, i) => dueJob(`job-${i}`));
  const result = claimDueJobs(jobs, options({ batchSize: 7 }));
  assert.equal(result.claimed.length, 7);
  assert.equal(result.jobs.filter((job) => job.leaseOwner !== null).length, 7);
  assert.equal(result.claimed[0].attemptCount, 1);
});

test("does not claim a job while another worker has a live lease", () => {
  const jobs = [dueJob("held", {
    leaseOwner: "existing-worker-token-000001",
    leaseUntil: "2027-01-02T12:01:00.000Z"
  })];
  const result = claimDueJobs(jobs, options());
  assert.equal(result.claimed.length, 0);
  assert.equal(result.jobs[0].leaseOwner, "existing-worker-token-000001");
});

test("reclaims a job after its previous worker lease expires", () => {
  const jobs = [dueJob("crashed-worker", {
    leaseOwner: "previous-worker-token-000001",
    leaseUntil: "2027-01-02T11:59:59.000Z",
    attemptCount: 1
  })];
  const result = claimDueJobs(jobs, options());
  assert.equal(result.claimed.length, 1);
  assert.equal(result.claimed[0].leaseOwner, "test-lease-token-crashed-worker-000000");
  assert.equal(result.claimed[0].attemptCount, 2);
});

test("rejects stale or foreign lease tokens and accepts the current live token", () => {
  const claimed = claimDueJobs([dueJob("lease-check")], options()).claimed[0];
  assert.equal(ownsLiveLease(claimed, claimed.leaseOwner, now), true);
  assert.equal(ownsLiveLease(claimed, "another-worker-token-000001", now), false);
  assert.equal(ownsLiveLease(claimed, claimed.leaseOwner, new Date("2027-01-02T12:01:00.000Z")), false);
});

test("does not claim non-due or terminal jobs", () => {
  const jobs = [
    dueJob("not-expired", { expiresAt: "2027-01-02T12:05:00.000Z" }),
    dueJob("backoff", { nextAttemptAt: "2027-01-02T12:05:00.000Z" }),
    dueJob("terminal", { state: "deleted" })
  ];
  assert.equal(claimDueJobs(jobs, options()).claimed.length, 0);
});

test("rejects unsafe batch, lease duration, and malformed lease token", () => {
  assert.throws(() => claimDueJobs([dueJob("a")], options({ batchSize: 0 })), RangeError);
  assert.throws(() => claimDueJobs([dueJob("a")], options({ batchSize: 101 })), RangeError);
  assert.throws(() => claimDueJobs([dueJob("a")], options({ leaseDurationMs: 999 })), RangeError);
  assert.throws(() => claimDueJobs([dueJob("a")], options({ createLeaseToken: () => "short" })), TypeError);
  assert.throws(() => claimDueJobs([dueJob("duplicate"), dueJob("duplicate")], options()), TypeError);
  assert.throws(() => claimDueJobs([dueJob("bad-attempt", { attemptCount: -1 })], options()), TypeError);
  assert.throws(() => claimDueJobs([dueJob("one"), dueJob("two")], options({ createLeaseToken: () => "same-lease-token-000000" })), TypeError);
});
