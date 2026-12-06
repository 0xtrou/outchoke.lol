/**
 * Cloudflare entry (wrangler.jsonc "main"). Wraps the Worker that OpenNext
 * builds into .open-next/worker.js and adds the daily janitor cron, which
 * used to be a Vercel cron hitting GET /api/worker.
 * Run `opennextjs-cloudflare build` first (npm run deploy / preview do).
 */
// @ts-ignore: generated at build time
import { default as handler } from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,

  async scheduled(_controller: unknown, env: CloudflareEnv, ctx: unknown) {
    const origin = env.NEXT_PUBLIC_APP_URL || "https://outchoke.solo.engineer";
    const req = new Request(new URL("/api/worker", origin), {
      method: "POST",
      headers: (env as { WORKER_SECRET?: string }).WORKER_SECRET
        ? { Authorization: `Bearer ${(env as { WORKER_SECRET?: string }).WORKER_SECRET}` }
        : {},
    });
    const res = await handler.fetch(req, env, ctx);
    console.log("[cron] /api/worker", res.status, await res.text());
  },
};

// @ts-ignore: generated at build time
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
