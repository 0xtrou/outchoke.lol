/**
 * Cloudflare entry (wrangler.jsonc "main"). Wraps the Worker that OpenNext
 * builds into .open-next/worker.js and adds the daily janitor cron, which
 * used to be a Vercel cron hitting GET /api/worker.
 * Run `opennextjs-cloudflare build` first (npm run deploy / preview do).
 */
import { BASE_PATH } from "./lib/base-path";
// @ts-ignore: generated at build time
import { default as handler } from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,

  async scheduled(_controller: unknown, env: CloudflareEnv, ctx: unknown) {
    // The app is mounted under its base path; only the origin of the env URL matters.
    const origin = new URL(env.NEXT_PUBLIC_APP_URL || "https://opensource.solo.engineer").origin;
    const req = new Request(`${origin}${BASE_PATH}/api/worker`, {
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
