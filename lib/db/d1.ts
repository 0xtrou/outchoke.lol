/**
 * The one way server code reaches the database. Production (Vercel) talks to
 * the `outchoke-db` gateway Worker over HTTPS (OUTCHOKE_DB_URL +
 * OUTCHOKE_DB_TOKEN; the Worker owns the D1 binding). Local dev and the tests
 * hand in a D1 binding (workerd/Miniflare via wrangler's platform proxy).
 *
 * Minimal structural types for the D1 API we use — the project builds
 * without @cloudflare/workers-types.
 */
export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes: number; last_row_id: number; [k: string]: unknown };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  /** Runs the statements in order inside ONE transaction (all or nothing). */
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

let override: D1Database | null = null;

/** Tests only: point every data function at a local D1. */
export function setDatabaseForTests(d: D1Database | null): void {
  override = d;
}

// ── HTTP implementation (Vercel -> gateway Worker) ──────────────────────────

const GATEWAY_TIMEOUT_MS = 8000;

/** One statement against the gateway: sql + binds; nothing runs until first/all/run/batch. */
class HttpStatement implements D1PreparedStatement {
  constructor(
    private readonly client: HttpD1,
    readonly sql: string,
    readonly params: unknown[] = []
  ) {}
  bind(...values: unknown[]): D1PreparedStatement {
    return new HttpStatement(this.client, this.sql, values);
  }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = await this.client.post<Record<string, unknown> | null>("/query", {
      sql: this.sql,
      params: this.params,
      mode: "first",
    });
    if (column !== undefined) return (row ? (row[column] ?? null) : null) as T | null;
    return row as T | null;
  }
  all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return this.client.post<D1Result<T>>("/query", { sql: this.sql, params: this.params, mode: "all" });
  }
  run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return this.client.post<D1Result<T>>("/query", { sql: this.sql, params: this.params, mode: "run" });
  }
}

/** D1Database over the gateway's POST /query and POST /batch. */
export class HttpD1 implements D1Database {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  prepare(sql: string): D1PreparedStatement {
    return new HttpStatement(this, sql);
  }

  /** ONE request, run by the gateway with env.DB.batch: all or nothing. */
  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    if (statements.length === 0) return [];
    const list = statements.map((s) => {
      if (!(s instanceof HttpStatement)) throw new Error("batch: statement was not prepared by this database");
      return { sql: s.sql, params: s.params };
    });
    return this.post<D1Result<T>[]>("/batch", { statements: list });
  }

  async post<R>(path: string, body: unknown): Promise<R> {
    const res = await this.fetchImpl(`${this.url.replace(/\/+$/, "")}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    });
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      throw new Error(`D1 gateway ${path}: HTTP ${res.status}, body is not JSON`);
    }
    if (!res.ok) {
      const msg = (parsed as { error?: string } | null)?.error ?? `HTTP ${res.status}`;
      throw new Error(`D1 gateway ${path}: ${msg}`);
    }
    return parsed as R;
  }
}

let http: HttpD1 | null = null;
let httpKey = "";

/**
 * A D1 binding set with setDatabaseForTests wins (tests); otherwise the gateway
 * when OUTCHOKE_DB_URL and OUTCHOKE_DB_TOKEN are set (production, and local dev
 * against `wrangler dev -c gateway/wrangler.jsonc`).
 */
export function db(): D1Database {
  if (override) return override;
  const url = process.env.OUTCHOKE_DB_URL;
  const token = process.env.OUTCHOKE_DB_TOKEN;
  if (url && token) {
    const key = `${url}\n${token}`;
    if (!http || httpKey !== key) {
      http = new HttpD1(url, token);
      httpKey = key;
    }
    return http;
  }
  throw new Error("no database: set OUTCHOKE_DB_URL and OUTCHOKE_DB_TOKEN (the outchoke-db gateway)");
}
/** Epoch milliseconds — every timestamp column is INTEGER ms. */
export const nowMs = (): number => Date.now();

/** D1 rejects `undefined` binds; booleans go in as 0/1. */
function binds(params: unknown[]): unknown[] {
  return params.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v));
}

export async function all<T>(sql: string, ...params: unknown[]): Promise<T[]> {
  const r = await db().prepare(sql).bind(...binds(params)).all<T>();
  return r.results ?? [];
}

export async function first<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
  return db().prepare(sql).bind(...binds(params)).first<T>();
}

export async function run(sql: string, ...params: unknown[]): Promise<D1Result> {
  return db().prepare(sql).bind(...binds(params)).run();
}
