import { createHash } from "node:crypto";
import { store } from "./store";

const WINDOW_SEC = 6 * 60 * 60;

/**
 * Server-side observation: a detail-page render IS the view. No client
 * beacon exists to fake. Dedup = one receipt per hashed IP+project per
 * window, enforced by the uniq_inter_dedupe index (no extra round-trip).
 */
export async function countView(projectId: string, ip: string): Promise<void> {
  if (!projectId || !ip || ip === "unknown") return;
  try {
    const ipHash = createHash("sha256").update(`outchoke:${ip}`).digest("hex").slice(0, 24);
    const windowBucket = Math.floor(Date.now() / (WINDOW_SEC * 1000));
    await store.recordMetric(
      projectId,
      "view",
      1,
      ipHash,
      `vw:${ipHash}:${projectId}:${windowBucket}`
    );
  } catch {
    /* views are best-effort — never break a render over them */
  }
}

export function ipFromHeaders(h: Headers): string {
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") ?? "";
}
