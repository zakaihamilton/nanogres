import assert from "node:assert/strict";
import test from "node:test";
import {
  InMemoryIdempotencyStore,
  withIdempotency,
} from "../src/lib/http/idempotency.ts";
import {
  createProblemDetails,
  createProblemResponse,
  isRetryableStatus,
} from "../src/lib/http/problem-details.ts";

test("isRetryableStatus classifies retryable HTTP status codes", () => {
  for (const status of [408, 429, 502, 503, 504]) {
    assert.equal(isRetryableStatus(status), true, `expected ${status} to be retryable`);
  }
  for (const status of [200, 201, 400, 401, 403, 404, 409, 422, 500]) {
    assert.equal(isRetryableStatus(status), false, `expected ${status} not to be retryable`);
  }
});

test("createProblemDetails and createProblemResponse produce RFC 9457 payloads", async () => {
  const problem = createProblemDetails({
    status: 503,
    title: "Service Unavailable",
    detail: "Upstream database is restarting.",
    instance: "/api/example",
    traceId: "trace-123",
  });
  assert.equal(problem.type, "about:blank");
  assert.equal(problem.title, "Service Unavailable");
  assert.equal(problem.status, 503);
  assert.equal(problem.retryable, true);
  assert.equal(problem.detail, "Upstream database is restarting.");
  assert.equal(problem.instance, "/api/example");
  assert.equal(problem.traceId, "trace-123");
  assert.equal(problem.error, "Upstream database is restarting.");

  const response = createProblemResponse({
    status: 429,
    title: "Too Many Requests",
    detail: "Rate limit exceeded.",
    traceId: "trace-456",
    retryAfter: 30,
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Content-Type"), "application/problem+json");
  assert.equal(response.headers.get("X-Trace-Id"), "trace-456");
  assert.equal(response.headers.get("Retry-After"), "30");
  const body = await response.json();
  assert.equal(body.retryable, true);
  assert.equal(body.traceId, "trace-456");
});

test("InMemoryIdempotencyStore enforces TTL and maxEntries", () => {
  let currentTime = 1000;
  const store = new InMemoryIdempotencyStore({
    ttlMs: 500,
    maxEntries: 2,
    now: () => currentTime,
  });

  store.set("k1", { status: 200, headers: [], body: "a", createdAt: 1000, expiresAt: 1500 });
  store.set("k2", { status: 200, headers: [], body: "b", createdAt: 1000, expiresAt: 1500 });
  store.set("k3", { status: 200, headers: [], body: "c", createdAt: 1000, expiresAt: 1500 });

  assert.equal(store.get("k1"), undefined, "oldest entry should be evicted");
  assert.equal(store.get("k2")?.body, "b");
  assert.equal(store.get("k3")?.body, "c");

  currentTime = 1500;
  assert.equal(store.get("k2"), undefined, "expired entry should not be returned");
});

test("withIdempotency passes through without header or on non-mutating methods", async () => {
  const store = new InMemoryIdempotencyStore();
  let calls = 0;
  const handler = () => {
    calls += 1;
    return new Response(JSON.stringify({ calls }), { status: 200 });
  };

  const r1 = await withIdempotency(new Request("https://example.test/api/items", { method: "POST" }), handler, { store });
  const r2 = await withIdempotency(new Request("https://example.test/api/items", { method: "POST" }), handler, { store });
  assert.equal(r1.headers.get("Idempotency-Replayed"), null);
  assert.equal(r2.headers.get("Idempotency-Replayed"), null);
  assert.equal(calls, 2);

  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    await withIdempotency(
      new Request("https://example.test/api/items", {
        method,
        headers: { "Idempotency-Key": "same-key" },
      }),
      handler,
      { store },
    );
  }
  assert.equal(calls, 5);
});

test("withIdempotency validates key length and returns 400 Problem Details", async () => {
  const store = new InMemoryIdempotencyStore();
  let calls = 0;
  const handler = () => {
    calls += 1;
    return new Response("ok", { status: 200 });
  };

  const emptyRes = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "   ", "X-Trace-Id": "t-empty" },
    }),
    handler,
    { store },
  );
  assert.equal(emptyRes.status, 400);
  assert.equal(emptyRes.headers.get("Content-Type"), "application/problem+json");
  assert.equal(emptyRes.headers.get("X-Trace-Id"), "t-empty");
  const emptyBody = await emptyRes.json();
  assert.equal(emptyBody.retryable, false);

  const longRes = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "x".repeat(256) },
    }),
    handler,
    { store },
  );
  assert.equal(longRes.status, 400);
  assert.equal(calls, 0);
});

test("withIdempotency replays cached response and scopes by method and pathname", async () => {
  const store = new InMemoryIdempotencyStore();
  let calls = 0;
  const handler = () => {
    calls += 1;
    return new Response(JSON.stringify({ id: calls }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };

  const first = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "key-1" },
    }),
    handler,
    { store },
  );
  assert.equal(first.status, 201);
  assert.equal(first.headers.get("Idempotency-Replayed"), null);
  assert.deepEqual(await first.json(), { id: 1 });

  const replay = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "key-1" },
    }),
    handler,
    { store },
  );
  assert.equal(replay.status, 201);
  assert.equal(replay.headers.get("Idempotency-Replayed"), "true");
  assert.deepEqual(await replay.json(), { id: 1 });
  assert.equal(calls, 1);

  const differentPath = await withIdempotency(
    new Request("https://example.test/api/other", {
      method: "POST",
      headers: { "Idempotency-Key": "key-1" },
    }),
    handler,
    { store },
  );
  assert.equal(differentPath.headers.get("Idempotency-Replayed"), null);
  assert.deepEqual(await differentPath.json(), { id: 2 });

  const differentMethod = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "PUT",
      headers: { "Idempotency-Key": "key-1" },
    }),
    handler,
    { store },
  );
  assert.equal(differentMethod.headers.get("Idempotency-Replayed"), null);
  assert.deepEqual(await differentMethod.json(), { id: 3 });
});

test("withIdempotency returns 409 retryable Problem Details for in-flight requests", async () => {
  const store = new InMemoryIdempotencyStore();
  let releaseHandler;
  const gate = new Promise((resolve) => {
    releaseHandler = resolve;
  });

  const firstPromise = withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "inflight-1" },
    }),
    async () => {
      await gate;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    { store },
  );

  const conflict = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "inflight-1" },
    }),
    () => new Response("should not run", { status: 200 }),
    { store },
  );
  assert.equal(conflict.status, 409);
  assert.equal(conflict.headers.get("Content-Type"), "application/problem+json");
  const conflictBody = await conflict.json();
  assert.equal(conflictBody.retryable, true);

  releaseHandler();
  const first = await firstPromise;
  assert.equal(first.status, 200);
});

test("withIdempotency does not cache 5xx responses and releases lock on 5xx or throw", async () => {
  const store = new InMemoryIdempotencyStore();
  let attempts = 0;

  const r500 = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "retry-5xx" },
    }),
    () => {
      attempts += 1;
      return new Response("upstream error", { status: 503 });
    },
    { store },
  );
  assert.equal(r500.status, 503);

  const r200 = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "retry-5xx" },
    }),
    () => {
      attempts += 1;
      return new Response("recovered", { status: 200 });
    },
    { store },
  );
  assert.equal(r200.status, 200);
  assert.equal(r200.headers.get("Idempotency-Replayed"), null);
  assert.equal(attempts, 2);

  await assert.rejects(
    () =>
      withIdempotency(
        new Request("https://example.test/api/items", {
          method: "POST",
          headers: { "Idempotency-Key": "retry-throw" },
        }),
        () => {
          throw new Error("boom");
        },
        { store },
      ),
    /boom/,
  );

  const afterThrow = await withIdempotency(
    new Request("https://example.test/api/items", {
      method: "POST",
      headers: { "Idempotency-Key": "retry-throw" },
    }),
    () => new Response("ok after throw", { status: 200 }),
    { store },
  );
  assert.equal(afterThrow.status, 200);
});
