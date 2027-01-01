import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedJson } from "../lib/request-body.ts";

test("reads a small JSON request body", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request_id: "12345678-1234-1234-1234-123456789012" })
  });
  assert.deepEqual(await readBoundedJson(request), {
    request_id: "12345678-1234-1234-1234-123456789012"
  });
});

test("rejects a body larger than the configured byte limit", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    body: JSON.stringify({ data: "x".repeat(128) })
  });
  assert.equal(await readBoundedJson(request, 64), null);
});

test("rejects malformed and non-UTF-8 JSON bodies", async () => {
  const malformed = new Request("https://example.test", { method: "POST", body: "{" });
  assert.equal(await readBoundedJson(malformed), null);

  const invalidUtf8 = new Request("https://example.test", {
    method: "POST",
    body: new Uint8Array([0xff, 0xfe, 0xfd])
  });
  assert.equal(await readBoundedJson(invalidUtf8), null);
});

test("rejects oversized declared content length before reading", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    headers: { "content-length": "5000" },
    body: "{}"
  });
  assert.equal(await readBoundedJson(request, 1024), null);
});


test("reads bounded JSON from a provider response", async () => {
  const response = new Response(JSON.stringify({ choices: [] }), {
    headers: { "content-type": "application/json" }
  });
  assert.deepEqual(await readBoundedJson(response, 128), { choices: [] });
});

test("rejects oversized provider responses", async () => {
  const response = new Response(JSON.stringify({ data: "x".repeat(256) }));
  assert.equal(await readBoundedJson(response, 64), null);
});

test("rejects oversized streamed bodies when content length is absent", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ data: "x".repeat(128) })));
        controller.close();
      }
    }),
    // Streaming requests do not carry a trustworthy Content-Length header.
    duplex: "half"
  });
  assert.equal(request.headers.get("content-length"), null);
  assert.equal(await readBoundedJson(request, 64), null);
});
