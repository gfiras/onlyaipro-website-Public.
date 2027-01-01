/**
 * Provider-neutral lifecycle contract for isolated preview runtimes.
 *
 * This module deliberately contains no provider SDK, network access, credentials,
 * customer-code execution, or acceptance-evidence generation.
 */
export type SandboxJobState =
  | "queued"
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "failed"
  | "expired"
  | "deleted";

export type SandboxJob = {
  id: string;
  ownerId: string;
  idempotencyKey: string;
  state: SandboxJobState;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  failureCode: string | null;
};

export type CreateSandboxJobInput = {
  ownerId: string;
  idempotencyKey: string;
  ttlSeconds: number;
};

export type SandboxLifecycleErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "OWNER_MISMATCH"
  | "INVALID_TRANSITION"
  | "IDEMPOTENCY_CONFLICT";

export class SandboxLifecycleError extends Error {
  public readonly code: SandboxLifecycleErrorCode;

  constructor(code: SandboxLifecycleErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "SandboxLifecycleError";
  }
}

/**
 * All operations are owner-scoped. Implementations must enforce ownership in
 * their storage query, not by trusting a caller-provided job object.
 */
export interface SandboxLifecycleProvider {
  create(input: CreateSandboxJobInput): Promise<SandboxJob>;
  get(ownerId: string, jobId: string): Promise<SandboxJob | null>;
  stop(ownerId: string, jobId: string): Promise<SandboxJob>;
  delete(ownerId: string, jobId: string): Promise<SandboxJob>;
  expireDue(now?: Date): Promise<number>;
}

export const SANDBOX_TTL_SECONDS = {
  min: 60,
  max: 60 * 60
} as const;

export function validateCreateInput(input: CreateSandboxJobInput): void {
  if (
    typeof input.ownerId !== "string" ||
    input.ownerId.trim().length === 0 ||
    input.ownerId.length > 128 ||
    typeof input.idempotencyKey !== "string" ||
    !/^[a-zA-Z0-9._:-]{8,128}$/.test(input.idempotencyKey) ||
    !Number.isInteger(input.ttlSeconds) ||
    input.ttlSeconds < SANDBOX_TTL_SECONDS.min ||
    input.ttlSeconds > SANDBOX_TTL_SECONDS.max
  ) {
    throw new SandboxLifecycleError("INVALID_INPUT", "Invalid sandbox job request.");
  }
}

export function assertOwner(ownerId: string, job: SandboxJob): void {
  if (job.ownerId !== ownerId) {
    // Do not reveal whether another tenant's job exists.
    throw new SandboxLifecycleError("NOT_FOUND", "Sandbox job was not found.");
  }
}
