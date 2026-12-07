import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { getPlatformProxy } from "wrangler";
import { setDatabaseForTests, type D1Database } from "@/lib/db/d1";

const ROOT = resolve(__dirname, "../..");
/**
 * A fresh local D1 (real workerd SQLite via wrangler's platform proxy) with migrations/
 * applied by the same `wrangler d1 migrations apply` the deploy uses, wired
 * in as the app's database. Call dispose() in afterAll.
 */
export async function freshD1(): Promise<{ db: D1Database; dispose: () => Promise<void> }> {
  const dir = mkdtempSync(join(tmpdir(), "outchoke-d1-"));
  execFileSync(
    "npx",
    ["wrangler", "d1", "migrations", "apply", "outchoke", "--local", "--persist-to", dir, "-c", "gateway/wrangler.jsonc"],
    { cwd: ROOT, stdio: "pipe", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } }
  );
  const proxy = await getPlatformProxy<{ DB: unknown }>({
    configPath: join(ROOT, "gateway/wrangler.jsonc"),
    persist: { path: join(dir, "v3") },
  });
  const db = proxy.env.DB as D1Database;
  setDatabaseForTests(db);
  return {
    db,
    dispose: async () => {
      setDatabaseForTests(null);
      await proxy.dispose();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
