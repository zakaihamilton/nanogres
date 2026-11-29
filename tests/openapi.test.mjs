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
