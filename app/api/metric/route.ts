import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Passive/intent metrics: { projectId, kind: view|link|pump, n }.
 * Fire-and-forget from the client; totals sync back via snapshot resync.
 * Generous limit — these are cheap counters, and one feed session sends a
 * handful of views at most.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("metric", ip, 180, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  let body: { projectId?: string; kind?: string; n?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const kind = body.kind === "view" || body.kind === "link" || body.kind === "pump" ? body.kind : null;
  if (!kind || !body.projectId || typeof body.projectId !== "string") {
    return Response.json({ error: "bad metric" }, { status: 400 });
  }
  const n = Math.min(50, Math.max(1, Math.floor(Number(body.n) || 1)));
  try {
    if (!(await store.projectExists(body.projectId))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }
    await store.recordMetric(body.projectId, kind, n, ip);
    // SSE echo — engagement/view counters move live instead of waiting
    // for a snapshot resync.
    await store.publishMetric(body.projectId, kind, n).catch(() => {});
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[metric]", err);
    return Response.json({ error: "metric lost" }, { status: 500 });
  }
}
