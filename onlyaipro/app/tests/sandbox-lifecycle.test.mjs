import test from "node:test";
import assert from "node:assert/strict";
import { InMemorySandboxLifecycleProvider } from "../lib/sandbox-runtime/in-memory-provider.ts";
import { SandboxLifecycleError } from "../lib/sandbox-runtime/lifecycle.ts";

const request = (ownerId = "customer-a", idempotencyKey = "request-0001", ttlSeconds = 120) => ({
  ownerId,
  idempotencyKey,
  ttlSeconds
});

test("creates a bounded job and returns the same job for an idempotent replay", async () => {
  const now = new Date("2027-01-02T10:00:00.000Z");
  const provider = new InMemorySandboxLifecycleProvider(() => now);
  const first = await provider.create(request());
  const replay = await provider.create(request());
  assert.equal(first.id, replay.id);
  assert.equal(first.state, "running");
  assert.equal(Date.parse(first.expiresAt) - Date.parse(first.createdAt), 120_000);
});

test("rejects idempotency-key reuse with different parameters", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  await provider.create(request());
  await assert.rejects(
    provider.create(request("customer-a", "request-0001", 180)),
    (error) => error instanceof SandboxLifecycleError && error.code === "IDEMPOTENCY_CONFLICT"
  );
});

test("does not disclose or mutate another customer's job", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const job = await provider.create(request("customer-a"));
  assert.equal(await provider.get("customer-b", job.id), null);
  await assert.rejects(
    provider.stop("customer-b", job.id),
    (error) => error instanceof SandboxLifecycleError && error.code === "NOT_FOUND"
  );
  assert.equal((await provider.get("customer-a", job.id)).state, "running");
});

test("stop and delete are idempotent and terminal states cannot be restarted", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const job = await provider.create(request());
  const stopped = await provider.stop("customer-a", job.id);
  assert.equal(stopped.state, "stopped");
  assert.equal((await provider.stop("customer-a", job.id)).state, "stopped");
  assert.equal((await provider.delete("customer-a", job.id)).state, "deleted");
  assert.equal((await provider.delete("customer-a", job.id)).state, "deleted");
});

test("expires due jobs and leaves unexpired jobs untouched", async () => {
  let now = new Date("2027-01-02T10:00:00.000Z");
  const provider = new InMemorySandboxLifecycleProvider(() => now);
  const due = await provider.create(request("customer-a", "request-due", 60));
  const later = await provider.create(request("customer-b", "request-later", 120));
  now = new Date("2027-01-02T10:01:01.000Z");
  assert.equal(await provider.expireDue(), 1);
  assert.equal((await provider.get("customer-a", due.id)).state, "expired");
  assert.equal((await provider.get("customer-b", later.id)).state, "running");
});

test("rejects invalid TTL and malformed idempotency keys", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  await assert.rejects(provider.create(request("customer-a", "short", 120)));
  await assert.rejects(provider.create(request("customer-a", "request-0002", 59)));
  await assert.rejects(provider.create(request("customer-a", "request-0003", 3601)));
});

test("expiry is inclusive at the exact TTL boundary and is idempotent", async () => {
  let now = new Date("2027-01-02T10:00:00.000Z");
  const provider = new InMemorySandboxLifecycleProvider(() => now);
  const job = await provider.create(request("customer-a", "request-boundary", 60));
  now = new Date("2027-01-02T10:01:00.000Z");
  assert.equal(await provider.expireDue(), 1);
  assert.equal((await provider.get("customer-a", job.id)).state, "expired");
  assert.equal(await provider.expireDue(), 0);
});

test("idempotent replay preserves the original job after deletion", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const original = await provider.create(request());
  await provider.delete("customer-a", original.id);
  const replay = await provider.create(request());
  assert.equal(replay.id, original.id);
  assert.equal(replay.state, "deleted");
  await assert.rejects(
    provider.create(request("customer-a", "request-0001", 180)),
    (error) => error instanceof SandboxLifecycleError && error.code === "IDEMPOTENCY_CONFLICT"
  );
});

test("concurrent idempotent creates converge on one job", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const jobs = await Promise.all(
    Array.from({ length: 20 }, () => provider.create(request("customer-a", "request-race", 120)))
  );
  assert.equal(new Set(jobs.map((job) => job.id)).size, 1);
});

test("cross-tenant delete is indistinguishable from a missing job", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const job = await provider.create(request("customer-a", "request-delete", 120));
  await assert.rejects(
    provider.delete("customer-b", job.id),
    (error) => error instanceof SandboxLifecycleError && error.code === "NOT_FOUND"
  );
  assert.equal((await provider.get("customer-a", job.id)).state, "running");
});

test("returned job snapshots cannot mutate stored state", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const job = await provider.create(request("customer-a", "request-snapshot", 120));
  job.state = "deleted";
  job.ownerId = "customer-b";
  const stored = await provider.get("customer-a", job.id);
  assert.equal(stored.state, "running");
  assert.equal(stored.ownerId, "customer-a");
});

test("keeps idempotency namespaces distinct when owner and key contain delimiters", async () => {
  const provider = new InMemorySandboxLifecycleProvider();
  const first = await provider.create(request("tenant:a", "key-00001", 120));
  const second = await provider.create(request("tenant", "a:key-00001", 120));
  assert.notEqual(first.id, second.id);
  assert.equal(first.ownerId, "tenant:a");
  assert.equal(second.ownerId, "tenant");
});
