import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * The one way server code reaches the database: the D1 binding `DB`
 * (wrangler.jsonc locally, deploy/production.json in production).
 *
 * Minimal structural types for the D1 API we use — the project builds
 * without @cloudflare/workers-types, and the tests hand in a Miniflare D1.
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

export function db(): D1Database {
  if (override) return override;
  const env = getCloudflareContext().env as unknown as { DB?: D1Database };
  if (!env.DB) throw new Error("D1 binding DB is missing (wrangler.jsonc d1_databases)");
  return env.DB;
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
