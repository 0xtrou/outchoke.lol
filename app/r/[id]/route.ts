import { store } from "@/lib/store";
import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Outbound transit: the browser must pass through here to leave, so the
 * click is observed server-side at the 302 — no client beacon involved.
 * Best-effort tier: per-IP throttle, no token ceremony. A ?ref= query on
 * the inbound link is re-appended to the target (target-site analytics),
 * never treated as part of the project id.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  // ids are registrable-root domains — anything URL-ish is junk, never an
  // open redirect.
  if (!id || /[/@:%?#]/.test(id)) {
    return new Response("bad target", { status: 400 });
  }

  try {
    await store.ensureInit();
    if (!(await store.projectExists(id))) {
      return new Response("not on the board", { status: 404 });
    }
  } catch {
    /* fail open to the redirect — a dead board shouldn't trap outbound links */
  }

  const ip = clientIp(req);
  if (!(await rateLimit("outbound", ip, 30, 60))) {
    return new Response("easy, turbo", { status: 429 });
  }

  void store.recordMetric(id, "link", 1, ipHash(ip)).catch(() => {});

  const ref = new URL(req.url).searchParams.get("ref");
  const suffix = ref && /^[A-Za-z0-9.-]{1,100}$/.test(ref) ? `?ref=${encodeURIComponent(ref)}` : "";
  return Response.redirect(`https://${id}${suffix}`, 302);
}
