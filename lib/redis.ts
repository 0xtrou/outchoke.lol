/**
 * Minimal Upstash Redis REST client. Uses the /pipeline endpoint for both
 * single commands (wrapped) and batches, so everything is one code path.
 * When env vars are missing, `redisEnabled` is false and the store falls
 * back to an in-memory demo implementation.
 *
 * Concurrency note: this app runs on Vercel serverless (Node), where worker
 * threads are not applicable — each instance is short-lived and isolated.
 * The right burst tools here are HTTP-level batching (this file: everything
 * goes through one /pipeline POST per call) plus per-instance single-flight
 * coalescing and micro-caches in the read routes (see /api/projects,
 * /api/candles).
 */

const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

export const redisEnabled = Boolean(url && token);

async function request(body: unknown): Promise<unknown[]> {
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`redis http ${res.status}`);
  const json = (await res.json()) as { result?: unknown[]; error?: string };
  if (json.error) throw new Error(`redis: ${json.error}`);
  return (json.result ?? []) as unknown[];
}

/** Run one command, e.g. cmd(["GET", "key"]). */
export async function cmd(command: string[]): Promise<unknown> {
  const [first] = await request([command]);
  return first;
}

/** Run a batch of commands atomically-ordered (Upstash executes in order). */
export async function pipeline(commands: string[][]): Promise<unknown[]> {
  return request(commands);
}
