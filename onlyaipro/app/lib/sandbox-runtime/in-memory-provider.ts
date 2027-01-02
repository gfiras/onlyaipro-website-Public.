import {
  assertOwner,
  SandboxLifecycleError,
  validateCreateInput,
  type CreateSandboxJobInput,
  type SandboxJob,
  type SandboxLifecycleProvider
} from "./lifecycle.ts";

/**
 * Test-only adapter. It does not start processes, execute code, call providers,
 * or produce sandbox_acceptance evidence. Never use it for customer handoff.
 */
export class InMemorySandboxLifecycleProvider implements SandboxLifecycleProvider {
  private readonly jobs = new Map<string, SandboxJob>();
  private readonly idempotency = new Map<string, string>();
  private sequence = 0;
  private readonly clock: () => Date;

  constructor(clock: () => Date = () => new Date()) {
    this.clock = clock;
  }

  async create(input: CreateSandboxJobInput): Promise<SandboxJob> {
    validateCreateInput(input);
    // Encode the tuple unambiguously: delimiter concatenation can collide when\n    // owner IDs and valid idempotency keys contain the same delimiter.\n    const key = JSON.stringify([input.ownerId, input.idempotencyKey]);
    const existingId = this.idempotency.get(key);
    if (existingId) {
      const existing = this.jobs.get(existingId);
      if (!existing) {
        throw new SandboxLifecycleError("IDEMPOTENCY_CONFLICT", "Idempotency record is inconsistent.");
      }
      // Compare the original request parameters, not a new expiry calculated
      // from the replay time. Replays remain deterministic after stop/delete.
      const originalTtl = Date.parse(existing.expiresAt) - Date.parse(existing.createdAt);
      if (originalTtl !== input.ttlSeconds * 1000) {
        throw new SandboxLifecycleError("IDEMPOTENCY_CONFLICT", "Idempotency key was used with different parameters.");
      }
      return { ...existing };
    }

    const now = this.clock();
    const job: SandboxJob = {
      id: `mock-sandbox-${++this.sequence}`,
      ownerId: input.ownerId,
      idempotencyKey: input.idempotencyKey,
      state: "running",
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + input.ttlSeconds * 1000).toISOString(),
      updatedAt: now.toISOString(),
      failureCode: null
    };
    this.jobs.set(job.id, job);
    this.idempotency.set(key, job.id);
    return { ...job };
  }

  async get(ownerId: string, jobId: string): Promise<SandboxJob | null> {
    const job = this.jobs.get(jobId);
    if (!job || job.ownerId !== ownerId) return null;
    return { ...job };
  }

  async stop(ownerId: string, jobId: string): Promise<SandboxJob> {
    const job = this.requireOwned(ownerId, jobId);
    if (job.state === "stopped" || job.state === "expired" || job.state === "deleted") {
      return { ...job };
    }
    if (job.state !== "running" && job.state !== "failed") {
      throw new SandboxLifecycleError("INVALID_TRANSITION", `Cannot stop a job in state ${job.state}.`);
    }
    job.state = "stopped";
    job.updatedAt = this.clock().toISOString();
    return { ...job };
  }

  async delete(ownerId: string, jobId: string): Promise<SandboxJob> {
    const job = this.requireOwned(ownerId, jobId);
    if (job.state === "deleted") return { ...job };
    job.state = "deleted";
    job.updatedAt = this.clock().toISOString();
    return { ...job };
  }

  async expireDue(now: Date = this.clock()): Promise<number> {
    let expired = 0;
    for (const job of this.jobs.values()) {
      if ((job.state === "running" || job.state === "failed" || job.state === "stopped") &&
          Date.parse(job.expiresAt) <= now.getTime()) {
        job.state = "expired";
        job.updatedAt = now.toISOString();
        expired += 1;
      }
    }
    return expired;
  }

  private requireOwned(ownerId: string, jobId: string): SandboxJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new SandboxLifecycleError("NOT_FOUND", "Sandbox job was not found.");
    assertOwner(ownerId, job);
    return job;
  }
}
