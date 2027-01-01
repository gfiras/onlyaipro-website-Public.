import test from "node:test";
import assert from "node:assert/strict";
import { decideProviderRetry } from "../lib/sandbox-runtime/retry-policy.ts";

test("uses bounded exponential backoff for retryable known failures", () => {
  assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: false, attempt: 1 }), {
    retry: true, nextAttempt: 2, delayMs: 1000
  });
  assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: false, attempt: 2 }), {
    retry: true, nextAttempt: 3, delayMs: 2000
  });
});

test("never retries unknown provider outcomes automatically", () => {
  assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: true, attempt: 1 }), {
    retry: false, reason: "outcome_unknown"
  });
});

test("does not retry permanent failures or exceed the attempt budget", () => {
  assert.deepEqual(decideProviderRetry({ retryable: false, outcomeUnknown: false, attempt: 1 }), {
    retry: false, reason: "not_retryable"
  });
  assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: false, attempt: 3 }), {
    retry: false, reason: "attempt_limit"
  });
});
