import test from "node:test";
import assert from "node:assert/strict";
import { getBearerToken } from "../lib/auth-header.ts";

test("reads a standard bearer token", () => {
  assert.equal(getBearerToken("Bearer abc.def-123_456"), "abc.def-123_456");
});

test("accepts case-insensitive scheme and surrounding whitespace", () => {
  assert.equal(getBearerToken("  bearer   token-value  "), "token-value");
});

test("rejects missing, malformed, or multi-part credentials", () => {
  for (const header of [null, "", "Basic abc", "Bearer", "Bearer token extra", "Bearer \\token"]) {
    assert.equal(getBearerToken(header), null);
  }
});
