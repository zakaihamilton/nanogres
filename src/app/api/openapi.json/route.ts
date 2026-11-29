import { buildOpenApiSpec } from "@/lib/openapi/spec";

export const runtime = "nodejs";

export function GET(): Response {
  return Response.json(buildOpenApiSpec(), {
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
