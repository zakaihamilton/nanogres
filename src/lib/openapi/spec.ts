interface OpenApiDocument {
  openapi: "3.1.0";
  info: { title: string; version: string; description: string };
  servers: Array<{ url: string; description: string }>;
  components: {
    securitySchemes: Record<string, Record<string, unknown>>;
    parameters: Record<string, Record<string, unknown>>;
    schemas: Record<string, Record<string, unknown>>;
  };
  paths: Record<string, Record<string, unknown>>;
}

type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

const ROUTES: ReadonlyArray<readonly [string, ReadonlyArray<HttpMethod>]> = [
  [
    "/api/auth/login",
    [
      "get"
    ]
  ],
  [
    "/api/auth/logout",
    [
      "post"
    ]
  ],
  [
    "/api/auth/session",
    [
      "get"
    ]
  ],
  [
    "/api/nanogres/stream",
    [
      "get"
    ]
  ],
  [
    "/api/nanogres/{segments}",
    [
      "delete",
      "get",
      "post",
      "put"
    ]
  ],
  [
    "/api/openapi.json",
    [
      "get"
    ]
  ],
  [
    "/api/organizations/select",
    [
      "post"
    ]
  ],
  [
    "/api/perminister/role-catalog",
    [
      "get"
    ]
  ],
  [
    "/api/workload-identity",
    [
      "post"
    ]
  ]
];

function toOperationId(method: HttpMethod, path: string): string {
  const camel = path
    .split("/")
    .filter((part) => part && part !== "api")
    .map((part) => part.replace(/[^A-Za-z0-9]/g, ""))
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join("");
  return `${method}${camel || "Root"}`;
}

function tagForPath(path: string): string {
  const first = path.split("/").find((part) => part && part !== "api");
  if (!first || first === "health" || first === "live" || first === "ready" || first === "openapi.json") {
    return "System";
  }
  return first
    .split("-")
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildOperation(method: HttpMethod, path: string): Record<string, unknown> {
  const pathParams = Array.from(path.matchAll(/\{([^}]+)\}/g), (m) => ({
    name: m[1],
    in: "path",
    required: true,
    schema: { type: "string" },
  }));
  const tag = tagForPath(path);
  const isMutating = method === "post" || method === "put" || method === "patch";
  const op: Record<string, unknown> = {
    operationId: toOperationId(method, path),
    summary: `${method.toUpperCase()} ${path}`,
    tags: [tag],
    parameters: [
      { $ref: "#/components/parameters/XTraceId" },
      ...(isMutating ? [{ $ref: "#/components/parameters/IdempotencyKey" }] : []),
      ...pathParams,
    ],
    responses: {
      "200": {
        description: "Success",
        content: { "application/json": { schema: { $ref: "#/components/schemas/GenericJsonObject" } } },
      },
      "400": {
        description: "Error response",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
    },
  };
  if (method === "post" || method === "put" || method === "patch") {
    op.requestBody = {
      required: false,
      content: { "application/json": { schema: { $ref: "#/components/schemas/GenericJsonObject" } } },
    };
  }
  if (tag !== "System") {
    op.security = [{ BearerAuth: [] }];
  }
  return op;
}

export function buildOpenApiSpec(): OpenApiDocument {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [path, methods] of ROUTES) {
    paths[path] = Object.fromEntries(methods.map((method) => [method, buildOperation(method, path)]));
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Nanogres API",
      version: "0.1.0",
      description: "Private control panel and workload-identity API for organization PostgreSQL databases.",
    },
    servers: [{ url: "/", description: "Current nanogres host" }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Perminister session JWT or service API key.",
        },
      },
      parameters: {
        XTraceId: {
          name: "X-Trace-Id",
          in: "header",
          required: false,
          description: "Optional cross-block correlation trace identifier.",
          schema: { type: "string", maxLength: 128 },
        },
        IdempotencyKey: {
          name: "Idempotency-Key",
          in: "header",
          required: false,
          description: "Optional caller-supplied key to safely retry mutating requests without duplicating side effects.",
          schema: { type: "string", minLength: 1, maxLength: 255 },
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["type", "title", "status", "retryable"],
          properties: {
            type: { type: "string", description: "URI reference identifying the problem type (RFC 9457)." },
            title: { type: "string", description: "Short, human-readable summary of the problem type." },
            status: { type: "integer", description: "HTTP status code." },
            detail: { type: "string", description: "Human-readable explanation specific to this occurrence." },
            instance: { type: "string", description: "URI reference identifying the specific occurrence." },
            retryable: { type: "boolean", description: "Whether the caller may safely retry the request." },
            traceId: { type: "string", description: "Correlation trace ID (mirrors X-Trace-Id)." },
            error: { type: "string", description: "Legacy/compact error message alias." },
          },
        },
        GenericJsonObject: {
          type: "object",
          additionalProperties: true,
        },
      },
    },
    paths,
  };
}
