import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshD1 } from "./helpers/d1";
import gateway, { type Env } from "../gateway/src/index";
import { HttpD1, setDatabaseForTests, type D1Database } from "@/lib/db/d1";
import { store } from "@/lib/store";
import { bearerMatches } from "@/lib/cron-auth";

// The gateway Worker (gateway/src/index.ts) in front of a real local D1, and the HTTP D1 client
// (lib/db/d1.ts) talking to it through a fetch that calls the Worker directly.
const TOKEN = "test-gateway-token-0123456789";
const URL_BASE = "https://outchoke-db.test";
let d1: D1Database;
let dispose: () => Promise<void>;
let env: Env;

const call = (path: string, init: RequestInit = {}, token: string | null = TOKEN) =>
  gateway.fetch(
    new Request(`${URL_BASE}${path}`, {
      method: "POST",
      ...init,
      headers: { ...(token === null ? {} : { authorization: `Bearer ${token}` }), ...(init.headers as object) },
    }),
    env
  );
const post = (path: string, body: unknown, token: string | null = TOKEN) =>
  call(path, { body: JSON.stringify(body) }, token);

beforeAll(async () => {
  ({ db: d1, dispose } = await freshD1());
  env = { DB: d1, OUTCHOKE_DB_TOKEN: TOKEN };
}, 60_000);
afterAll(async () => {
  await dispose?.();
});

describe("gateway auth and routing", () => {
  it("answers 401 without a token, with a wrong one, with a prefix of the right one", async () => {
    expect((await post("/query", { sql: "SELECT 1" }, null)).status).toBe(401);
    expect((await post("/query", { sql: "SELECT 1" }, "nope")).status).toBe(401);
    expect((await post("/query", { sql: "SELECT 1" }, TOKEN.slice(0, -1))).status).toBe(401);
    expect((await post("/batch", { statements: [{ sql: "SELECT 1" }] }, "nope")).status).toBe(401);
    const bad = await gateway.fetch(
      new Request(`${URL_BASE}/query`, { method: "POST", headers: { authorization: "Basic abc" }, body: "{}" }),
      env
    );
    expect(bad.status).toBe(401);
  });
  it("never authorizes when the secret is unset", async () => {
    const r = await gateway.fetch(
      new Request(`${URL_BASE}/query`, { method: "POST", headers: { authorization: "Bearer " }, body: "{}" }),
      { DB: env.DB }
    );
    expect(r.status).toBe(401);
    const r2 = await gateway.fetch(
      new Request(`${URL_BASE}/query`, { method: "POST", headers: { authorization: "Bearer undefined" }, body: "{}" }),
      { DB: env.DB }
    );
    expect(r2.status).toBe(401);
  });
  it("405 for non-POST on the API paths, nothing at / or elsewhere", async () => {
    for (const method of ["GET", "PUT", "DELETE", "HEAD"]) {
      const r = await gateway.fetch(new Request(`${URL_BASE}/query`, { method }), env);
      expect(r.status).toBe(405);
    }
    for (const path of ["/", "/health", "/query/x"]) {
      const r = await gateway.fetch(new Request(`${URL_BASE}${path}`, { method: "GET" }), env);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe("");
    }
  });
  it("400 on bad bodies", async () => {
    expect((await call("/query", { body: "not json" })).status).toBe(400);
    expect((await post("/query", { sql: 5 })).status).toBe(400);
    expect((await post("/query", { sql: "SELECT 1", mode: "drop" })).status).toBe(400);
    expect((await post("/query", { sql: "SELECT 1", params: "x" })).status).toBe(400);
    expect((await post("/batch", { statements: [] })).status).toBe(400);
    expect((await post("/batch", { statements: [{ nope: 1 }] })).status).toBe(400);
  });
});

describe("gateway queries", () => {
  it("returns the D1 result shape unchanged for first / all / run", async () => {
    const first = await (await post("/query", { sql: "SELECT ? AS a, ? AS b", params: [1, "x"], mode: "first" })).json();
    expect(first).toEqual({ a: 1, b: "x" });
    expect(await (await post("/query", { sql: "SELECT 1 WHERE 0", mode: "first" })).json()).toBeNull();
    const all = (await (await post("/query", { sql: "SELECT kind, COUNT(*) AS n FROM prompt_messages GROUP BY kind ORDER BY kind" })).json()) as {
      results: unknown[];
      success: boolean;
      meta: object;
    };
    expect(all.success).toBe(true);
    expect(all.results).toEqual([
      { kind: "choke", n: 1000 },
      { kind: "pump", n: 1000 },
    ]);
    expect(all.meta).toBeTypeOf("object");
    const run = (await (await post("/query", { sql: "DELETE FROM rate_limits WHERE 0", mode: "run" })).json()) as {
      success: boolean;
      meta: { changes: number };
    };
    expect(run.success).toBe(true);
    expect(run.meta.changes).toBe(0);
  });
  it("passes SQL errors back as 500 with the message", async () => {
    const r = await post("/query", { sql: "SELECT * FROM no_such_table" });
    expect(r.status).toBe(500);
    expect(((await r.json()) as { error: string }).error).toMatch(/no_such_table/);
  });
  it("batch is one transaction: a failing statement rolls every statement back", async () => {
    await d1.prepare("CREATE TABLE IF NOT EXISTS gw_t (id INTEGER PRIMARY KEY, v TEXT NOT NULL)").run();
    const r = await post("/batch", {
      statements: [
        { sql: "INSERT INTO gw_t (id, v) VALUES (?, ?)", params: [1, "a"] },
        { sql: "INSERT INTO gw_t (id, v) VALUES (?, ?)", params: [2, null] }, // NOT NULL violation
      ],
    });
    expect(r.status).toBe(500);
    expect((await d1.prepare("SELECT COUNT(*) AS n FROM gw_t").first<{ n: number }>())!.n).toBe(0);
    const ok = await post("/batch", {
      statements: [
        { sql: "INSERT INTO gw_t (id, v) VALUES (?, ?)", params: [1, "a"] },
        { sql: "SELECT v FROM gw_t WHERE id = ?", params: [1] },
      ],
    });
    expect(ok.status).toBe(200);
    const res = (await ok.json()) as { results: unknown[]; meta: { changes: number } }[];
    expect(res).toHaveLength(2);
    expect(res[0].meta.changes).toBe(1);
    expect(res[1].results).toEqual([{ v: "a" }]);
  });
});

describe("HttpD1 client against the gateway", () => {
  const viaGateway = (token = TOKEN) =>
    new HttpD1(URL_BASE, token, ((input: RequestInfo | URL, init?: RequestInit) =>
      gateway.fetch(new Request(input as string, init), env)) as typeof fetch);

  it("implements first (with and without a column), all, run", async () => {
    const h = viaGateway();
    expect(await h.prepare("SELECT ? AS a").bind(7).first()).toEqual({ a: 7 });
    expect(await h.prepare("SELECT ? AS a, 'z' AS b").bind(7).first("b")).toBe("z");
    expect(await h.prepare("SELECT 1 WHERE 0").first()).toBeNull();
    expect((await h.prepare("SELECT 1 AS one").all()).results).toEqual([{ one: 1 }]);
    expect((await h.prepare("DELETE FROM gw_t WHERE id = ?").bind(99).run()).meta.changes).toBe(0);
  });
  it("batch is all-or-nothing through the client", async () => {
    const h = viaGateway();
    await h.prepare("DELETE FROM gw_t").run();
    await expect(
      h.batch([
        h.prepare("INSERT INTO gw_t (id, v) VALUES (?, ?)").bind(10, "x"),
        h.prepare("INSERT INTO gw_t (id, v) VALUES (?, ?)").bind(11, null),
      ])
    ).rejects.toThrow(/gw_t|NOT NULL/);
    expect((await h.prepare("SELECT COUNT(*) AS n FROM gw_t").first<{ n: number }>())!.n).toBe(0);
    const res = await h.batch([
      h.prepare("INSERT INTO gw_t (id, v) VALUES (?, ?)").bind(10, "x"),
      h.prepare("INSERT INTO gw_t (id, v) VALUES (?, ?)").bind(11, "y"),
    ]);
    expect(res.map((r) => r.meta.changes)).toEqual([1, 1]);
    expect(await h.batch([])).toEqual([]);
  });
  it("throws on a rejected token", async () => {
    await expect(viaGateway("wrong").prepare("SELECT 1").first()).rejects.toThrow(/unauthorized/);
  });
  it("the app's data functions behave the same over the gateway as on the binding", async () => {
    setDatabaseForTests(viaGateway());
    try {
      const a = await store.submitProject({
        id: "gateway-check.dev",
        name: "GATEWAY",
        tagline: "over http",
        icon: "package",
        uid: "anon#gw0001",
        sub: "u_gateway00000000000000000",
      });
      expect(a).toBeTruthy();
      const via = (await store.listProjects()).map((p) => p.id);
      setDatabaseForTests(d1);
      const direct = (await store.listProjects()).map((p) => p.id);
      expect(via).toEqual(direct);
      expect(direct).toContain("gateway-check.dev");
    } finally {
      setDatabaseForTests(d1);
    }
  });
});

describe("cron bearer auth", () => {
  const req = (auth?: string) => new Request("https://x.test/api/worker", { headers: auth ? { authorization: auth } : {} });
  it("accepts CRON_SECRET and WORKER_SECRET, nothing else", () => {
    const env = { CRON_SECRET: "cron-secret-value", WORKER_SECRET: "worker-secret-value" } as unknown as NodeJS.ProcessEnv;
    expect(bearerMatches(req("Bearer cron-secret-value"), env)).toBe(true);
    expect(bearerMatches(req("Bearer worker-secret-value"), env)).toBe(true);
    expect(bearerMatches(req("Bearer cron-secret-valuX"), env)).toBe(false);
    expect(bearerMatches(req("Bearer short"), env)).toBe(false);
    expect(bearerMatches(req("cron-secret-value"), env)).toBe(false);
    expect(bearerMatches(req(), env)).toBe(false);
  });
  it("fails closed when no secret is configured", () => {
    expect(bearerMatches(req("Bearer undefined"), {} as NodeJS.ProcessEnv)).toBe(false);
    expect(bearerMatches(req("Bearer x"), { CRON_SECRET: "" } as unknown as NodeJS.ProcessEnv)).toBe(false);
  });
});
