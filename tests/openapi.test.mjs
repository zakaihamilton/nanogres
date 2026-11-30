import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { buildOpenApiSpec } from "../src/lib/openapi/spec.ts";

const REPO_ROOT = resolve(import.meta.dirname, "..");

test("openapi.json matches buildOpenApiSpec without drift", () => {
  const committed = JSON.parse(readFileSync(resolve(REPO_ROOT, "openapi.json"), "utf8"));
  assert.deepEqual(committed, buildOpenApiSpec());
  assert.equal(committed.openapi, "3.1.0");
});

test("openapi spec defines IdempotencyKey parameter and attaches it to mutating operations", () => {
  const spec = buildOpenApiSpec();
  const param = spec.components.parameters.IdempotencyKey;
  assert.ok(param, "components.parameters.IdempotencyKey should exist");
  assert.equal(param.name, "Idempotency-Key");
  assert.equal(param.in, "header");
  assert.equal(param.required, false);
  assert.deepEqual(param.schema, { type: "string", minLength: 1, maxLength: 255 });

  let mutatingCount = 0;
  for (const [, methods] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const params = operation.parameters ?? [];
      const hasIdempotency = params.some(
        (p) => p.$ref === "#/components/parameters/IdempotencyKey",
      );
      if (method === "post" || method === "put" || method === "patch") {
        mutatingCount += 1;
        assert.equal(
          hasIdempotency,
          true,
          `Mutating operation ${method.toUpperCase()} should reference IdempotencyKey`,
        );
      } else {
        assert.equal(
          hasIdempotency,
          false,
          `Non-mutating operation ${method.toUpperCase()} should not reference IdempotencyKey`,
        );
      }
    }
  }
  assert.ok(mutatingCount > 0, "Expected at least one mutating operation in spec");
});

test("openapi spec ErrorResponse conforms to RFC 9457 Problem Details", () => {
  const spec = buildOpenApiSpec();
  const schema = spec.components.schemas.ErrorResponse;
  assert.ok(schema, "components.schemas.ErrorResponse should exist");
  assert.equal(schema.type, "object");
  assert.deepEqual(schema.required, ["type", "title", "status", "retryable"]);
  for (const field of [
    "type",
    "title",
    "status",
    "detail",
    "instance",
    "retryable",
    "traceId",
    "error",
  ]) {
    assert.ok(schema.properties[field], `ErrorResponse.properties.${field} should exist`);
  }
});
