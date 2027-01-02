/**
 * Pure lease-protocol model for tests and design validation only.
 *
 * This is NOT an atomic database claim, durable queue, scheduler, or production
 * worker implementation. A persistent adapter must implement the equivalent
 * operation transactionally (for example, row locks with SKIP LOCKED).
 */
export type LeaseableJob = {
  id: string;
  state: string;
  expiresAt: string;
  nextAttemptAt: string;
  leaseOwner: string | null;
  leaseUntil: string | null;
  attemptCount: number;
};

export type LeaseClaimOptions = {
  now: Date;
  batchSize: number;
  leaseDurationMs: number;
  createLeaseToken: (jobId: string) => string;
};

export type LeaseClaimResult<T extends LeaseableJob> = {
  jobs: T[];
  claimed: T[];
};

const TERMINAL_STATES = new Set(["stopped", "failed", "expired", "deleted"]);

export function claimDueJobs<T extends LeaseableJob>(
  jobs: readonly T[],
  options: LeaseClaimOptions
): LeaseClaimResult<T> {
  const { now, batchSize, leaseDurationMs, createLeaseToken } = options;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    throw new RangeError("batchSize must be an integer between 1 and 100.");
  }
  if (!Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 1_000 || leaseDurationMs > 15 * 60_000) {
    throw new RangeError("leaseDurationMs must be between 1000 and 900000.");
  }

  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) throw new RangeError("now must be a valid date.");
  const ids = new Set<string>();
  for (const job of jobs) {
    if (!job.id || ids.has(job.id)) throw new TypeError("Job IDs must be non-empty and unique.");
    if (!Number.isSafeInteger(job.attemptCount) || job.attemptCount < 0) {
      throw new TypeError("attemptCount must be a non-negative safe integer.");
    }
    ids.add(job.id);
  }

  const eligible = jobs
    .filter((job) => {
      if (TERMINAL_STATES.has(job.state)) return false;
      const expiresAt = Date.parse(job.expiresAt);
      const nextAttemptAt = Date.parse(job.nextAttemptAt);
      const leaseUntil = job.leaseUntil === null ? Number.NaN : Date.parse(job.leaseUntil);
      const leaseActive = job.leaseOwner !== null && Number.isFinite(leaseUntil) && leaseUntil > nowMs;
      return Number.isFinite(expiresAt) &&
        Number.isFinite(nextAttemptAt) &&
        expiresAt <= nowMs &&
        nextAttemptAt <= nowMs &&
        !leaseActive;
    })
    .slice(0, batchSize);

  const claimsById = new Map<string, T>();
  const issuedTokens = new Set<string>();
  for (const job of eligible) {
    const token = createLeaseToken(job.id);
    if (typeof token !== "string" || token.trim().length < 16 || token.length > 256) {
      throw new TypeError("Lease tokens must be non-empty unpredictable strings of at least 16 characters.");
    }
    if (issuedTokens.has(token)) throw new TypeError("Lease tokens must be unique within a claim batch.");
    issuedTokens.add(token);
    claimsById.set(job.id, {
      ...job,
      leaseOwner: token,
      leaseUntil: new Date(nowMs + leaseDurationMs).toISOString(),
      attemptCount: job.attemptCount + 1
    });
  }

  const updatedJobs = jobs.map((job) => claimsById.get(job.id) ?? { ...job });
  const claimed = eligible.map((job) => claimsById.get(job.id) as T);
  return { jobs: updatedJobs, claimed };
}

/** A worker must present its exact token while the lease is still live. */
export function ownsLiveLease(job: LeaseableJob, token: string, now: Date): boolean {
  if (!token || job.leaseOwner !== token || job.leaseUntil === null) return false;
  const leaseUntil = Date.parse(job.leaseUntil);
  return Number.isFinite(leaseUntil) && leaseUntil > now.getTime();
}
