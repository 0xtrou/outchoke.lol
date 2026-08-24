import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Free hype taps (⚡ double-tap). Clients batch taps and post them together;
 * the store throttles broadcast events to ~1/s per project.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("click", ip, 90, 60))) {
    return Response.json({ error: "easy, turbo" }, { status: 429 });
  }
  let body: { projectId?: string; n?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const n = Math.min(12, Math.max(1, Math.floor(Number(body.n) || 1)));
  if (!body.projectId || typeof body.projectId !== "string") {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  try {
    if (!(await store.projectExists(body.projectId))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }
    await store.addClicks(body.projectId, n);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[click]", err);
    return Response.json({ error: "tap lost" }, { status: 500 });
  }
}
