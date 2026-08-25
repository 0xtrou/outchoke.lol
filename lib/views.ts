import { ipHash } from "./ratelimit";
import { store } from "./store";

const WINDOW_SEC = 30 * 60; // repeats count again after 30min

/**
 * Server-side observation: a detail-page render IS the view. No client
 * beacon exists to fake. Dedup = one receipt per hashed IP+project per
 * window, enforced by the uniq_inter_dedupe index (no extra round-trip).
 */
export async function countView(projectId: string, ip: string): Promise<void> {
  if (!projectId || !ip || ip === "unknown") return;
  try {
    const hash = ipHash(ip);
    const windowBucket = Math.floor(Date.now() / (WINDOW_SEC * 1000));
    await store.recordMetric(
      projectId,
      "view",
      1,
      hash,
      `vw:${hash}:${projectId}:${windowBucket}`
    );
  } catch {
    /* views are best-effort — never break a render over them */
  }
}

/** Search→click arrival: the search palette links carry `?src=search`, and
 *  the /p/[id] render observes it server-side — same contract as views (no
 *  client beacon exists to fake), one receipt per hashed IP+project/window. */
export async function countSearchClick(projectId: string, ip: string): Promise<void> {
  if (!projectId || !ip || ip === "unknown") return;
  try {
    const hash = ipHash(ip);
    const windowBucket = Math.floor(Date.now() / (WINDOW_SEC * 1000));
    await store.recordMetric(
      projectId,
      "search",
      1,
      hash,
      `sc:${hash}:${projectId}:${windowBucket}`
    );
  } catch {
    /* best-effort, same as views */
  }
}

export function ipFromHeaders(h: Headers): string {
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") ?? "";
}
