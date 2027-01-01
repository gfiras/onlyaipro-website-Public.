/**
 * Conservative retry policy for future provider adapters.
 *
 * Unknown outcomes are never retried automatically: the adapter must reconcile
 * provider state by its idempotency key before attempting another mutation.
 */
export type ProviderOperationOutcome = {
  retryable: boolean;
  outcomeUnknown: boolean;
  attempt: number;
};

export type RetryDecision =
  | { retry: true; nextAttempt: number; delayMs: number }
  | { retry: false; reason: "not_retryable" | "outcome_unknown" | "attempt_limit" };

export const MAX_PROVIDER_ATTEMPTS = 3;
export const MAX_RETRY_DELAY_MS = 10_000;

export function decideProviderRetry(
  outcome: ProviderOperationOutcome
): RetryDecision {
  if (outcome.outcomeUnknown) return { retry: false, reason: "outcome_unknown" };
  if (!outcome.retryable) return { retry: false, reason: "not_retryable" };
  if (!Number.isInteger(outcome.attempt) || outcome.attempt < 1 ||
      outcome.attempt >= MAX_PROVIDER_ATTEMPTS) {
    return { retry: false, reason: "attempt_limit" };
  }

  const nextAttempt = outcome.attempt + 1;
  return {
    retry: true,
    nextAttempt,
    delayMs: Math.min(1_000 * 2 ** (outcome.attempt - 1), MAX_RETRY_DELAY_MS)
  };
}
