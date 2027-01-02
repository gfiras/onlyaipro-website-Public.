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

test("rejects invalid attempt numbers without scheduling retries", () => {
  for (const attempt of [0, -1, 1.5, Number.NaN]) {
    assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: false, attempt }), {
      retry: false, reason: "attempt_limit"
    });
  }
});

test("unknown outcomes take precedence over retryable flags at every attempt", () => {
  for (const attempt of [1, 2, 3]) {
    assert.deepEqual(decideProviderRetry({ retryable: true, outcomeUnknown: true, attempt }), {
      retry: false, reason: "outcome_unknown"
    });
  }
});
