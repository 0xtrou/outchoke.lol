/**
 * outchoke-db: the only way anything outside Cloudflare reaches the outchoke D1 database.
 * The Vercel app (lib/db/d1.ts, HTTP client) calls it with a bearer token.
 *
 *   POST /query  { sql, params?, mode?: "first" | "all" | "run" }  -> the D1 result, unchanged
 *                (first: the row or null; all/run: { results, success, meta })
 *   POST /batch  { statements: [{ sql, params? }, ...] }           -> D1Result[], one transaction (env.DB.batch)
 *
 * Auth: `Authorization: Bearer <OUTCHOKE_DB_TOKEN>`, compared in constant time. 401 without it,
 * 405 for anything but POST, 404 for every other path (nothing is served at `/`).
 */

// Structural D1 types shared with the app (type-only: erased at build, the Worker bundles no app code).
import type { D1Database, D1PreparedStatement } from "../../lib/db/d1";

export interface Env {
  DB: D1Database;
  OUTCHOKE_DB_TOKEN?: string;
}

type Mode = "first" | "all" | "run";
interface Stmt {
  sql: string;
  params?: unknown[];
}

const MAX_BODY = 1_000_000;
const MAX_BATCH = 200;
const enc = new TextEncoder();

/** Constant-time string compare: hash both sides so the length does not leak, then XOR-fold. */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const isStmt = (s: unknown): s is Stmt => {
  if (!s || typeof s !== "object") return false;
  const { sql, params } = s as Stmt;
  return typeof sql === "string" && sql.length > 0 && (params === undefined || Array.isArray(params));
};

const prepare = (db: D1Database, s: Stmt): D1PreparedStatement => {
  const st = db.prepare(s.sql);
  return s.params?.length ? st.bind(...s.params) : st;
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path !== "/query" && path !== "/batch") return new Response(null, { status: 404 });
    if (req.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });

    const token = env.OUTCHOKE_DB_TOKEN;
    const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
    // An unset secret must never authorize anything, not even an empty bearer.
    if (!token || !m || !(await safeEqual(m[1], token))) {
      return json({ error: "unauthorized" }, 401);
    }

    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX_BODY) return json({ error: "body too large" }, 413);
    let body: unknown;
    try {
      const text = await req.text();
      if (text.length > MAX_BODY) return json({ error: "body too large" }, 413);
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid json" }, 400);
    }

    try {
      if (path === "/query") {
        if (!isStmt(body)) return json({ error: "expected { sql, params?, mode? }" }, 400);
        const mode = ((body as { mode?: Mode }).mode ?? "all") as Mode;
        if (mode !== "first" && mode !== "all" && mode !== "run") return json({ error: "bad mode" }, 400);
        const st = prepare(env.DB, body);
        return json(mode === "first" ? await st.first() : mode === "run" ? await st.run() : await st.all());
      }
      const stmts = (body as { statements?: unknown })?.statements;
      if (!Array.isArray(stmts) || stmts.length === 0 || stmts.length > MAX_BATCH || !stmts.every(isStmt)) {
        return json({ error: `expected { statements: [{ sql, params? }] } with 1..${MAX_BATCH} items` }, 400);
      }
      return json(await env.DB.batch(stmts.map((s) => prepare(env.DB, s))));
    } catch (e) {
      // D1 errors carry the SQL message; pass it back so the client can throw it as the same Error.
      return json({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  },
};
