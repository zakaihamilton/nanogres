function buildProblemResponse(options: {
  status: number;
  title: string;
  detail: string;
  retryable: boolean;
  traceId?: string;
}): Response {
  const body: Record<string, unknown> = {
    type: "about:blank",
    title: options.title,
    status: options.status,
    detail: options.detail,
    retryable: options.retryable,
    error: options.detail,
  };
  const headers = new Headers({ "Content-Type": "application/problem+json" });
  if (options.traceId !== undefined) {
    body.traceId = options.traceId;
    headers.set("X-Trace-Id", options.traceId);
  }
  return new Response(JSON.stringify(body), {
    status: options.status,
    headers,
  });
}

export interface StoredIdempotentResponse {
  status: number;
  headers: Array<[string, string]>;
  body: string;
  createdAt: number;
  expiresAt: number;
}

export interface IdempotencyStore {
  get(
    scopedKey: string,
  ): Promise<StoredIdempotentResponse | undefined> | StoredIdempotentResponse | undefined;
  set(scopedKey: string, value: StoredIdempotentResponse): Promise<void> | void;
  acquireInFlight(scopedKey: string): Promise<boolean> | boolean;
  releaseInFlight(scopedKey: string): Promise<void> | void;
}

export interface InMemoryIdempotencyStoreOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

export interface WithIdempotencyOptions {
  store?: IdempotencyStore;
  ttlMs?: number;
  now?: () => number;
  traceId?: string;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 1000;
const NON_MUTATING_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export class InMemoryIdempotencyStore implements IdempotencyStore {
  readonly ttlMs: number;
  readonly maxEntries: number;
  private readonly now: () => number;
  private readonly entries = new Map<string, StoredIdempotentResponse>();
  private readonly inFlight = new Set<string>();

  constructor(options: InMemoryIdempotencyStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.now = options.now ?? (() => Date.now());
  }

  get(scopedKey: string): StoredIdempotentResponse | undefined {
    const entry = this.entries.get(scopedKey);
    if (!entry) {
      return undefined;
    }
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(scopedKey);
      return undefined;
    }
    return entry;
  }

  set(scopedKey: string, value: StoredIdempotentResponse): void {
    if (!this.entries.has(scopedKey) && this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(scopedKey, value);
  }

  acquireInFlight(scopedKey: string): boolean {
    if (this.inFlight.has(scopedKey)) {
      return false;
    }
    this.inFlight.add(scopedKey);
    return true;
  }

  releaseInFlight(scopedKey: string): void {
    this.inFlight.delete(scopedKey);
  }
}

const defaultStore = new InMemoryIdempotencyStore();

export async function withIdempotency(
  request: Request,
  handler: () => Promise<Response> | Response,
  options: WithIdempotencyOptions = {},
): Promise<Response> {
  const method = request.method.toUpperCase();
  if (NON_MUTATING_METHODS.has(method)) {
    return await handler();
  }

  const rawKey = request.headers.get("Idempotency-Key");
  if (rawKey === null) {
    return await handler();
  }

  const traceId = options.traceId ?? request.headers.get("X-Trace-Id") ?? undefined;
  const trimmedKey = rawKey.trim();
  if (trimmedKey.length < 1 || rawKey.length > 255) {
    return buildProblemResponse({
      status: 400,
      title: "Invalid Idempotency-Key",
      detail: "Idempotency-Key header must be between 1 and 255 characters.",
      retryable: false,
      traceId,
    });
  }

  const pathname = new URL(request.url).pathname;
  const scopedKey = `${method}:${pathname}:${rawKey}`;
  const store = options.store ?? defaultStore;
  const now = options.now ?? (() => Date.now());
  const ttlMs =
    options.ttlMs ??
    (store instanceof InMemoryIdempotencyStore ? store.ttlMs : DEFAULT_TTL_MS);

  const cached = await store.get(scopedKey);
  if (cached) {
    const headers = new Headers(cached.headers);
    headers.set("Idempotency-Replayed", "true");
    return new Response(cached.body, {
      status: cached.status,
      headers,
    });
  }

  const acquired = await store.acquireInFlight(scopedKey);
  if (!acquired) {
    return buildProblemResponse({
      status: 409,
      title: "Idempotency-Key Conflict",
      detail: "A request with this Idempotency-Key is currently in progress.",
      retryable: true,
      traceId,
    });
  }

  try {
    const response = await handler();
    if (response.status < 500) {
      const body = await response.clone().text();
      const createdAt = now();
      await store.set(scopedKey, {
        status: response.status,
        headers: Array.from(response.headers.entries()),
        body,
        createdAt,
        expiresAt: createdAt + ttlMs,
      });
    }
    return response;
  } finally {
    await store.releaseInFlight(scopedKey);
  }
}
