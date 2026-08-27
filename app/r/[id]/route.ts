import { store } from "@/lib/store";
import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Outbound transit: the browser must pass through here to leave, so the
 * click is observed server-side at the 302 — no client beacon involved.
 * Best-effort tier: per-IP throttle, no token ceremony. Inbound ?ref=
 * passes through untouched; we ALSO stamp standard UTM params so victim
 * sites' analytics attribute us as a source by default.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  // ids are registrable-root domains — anything URL-ish is junk, never an
  // open redirect.
  if (!id || /[/@:%?#]/.test(id)) {
    return new Response("bad target", { status: 400 });
  }

  let exists = false;
  try {
    await store.ensureInit();
    exists = await store.projectExists(id);
  } catch {
    /* fail closed — a dead board must not 302 unknown ids out
       (open-redirect-shaped under outage). Legit outbound clicks break for
       the blip's duration; that's the acceptable side of the trade. */
  }
  if (!exists) {
    return new Response("not on the board", { status: 404 });
  }

  const ip = clientIp(req);
  if (!(await rateLimit("outbound", ip, 30, 60))) {
    return new Response("easy, turbo", { status: 429 });
  }

  void store.recordMetric(id, "link", 1, ipHash(ip)).catch(() => {});

  const qs = new URLSearchParams();
  const ref = new URL(req.url).searchParams.get("ref");
  if (ref && /^[A-Za-z0-9.-]{1,100}$/.test(ref)) qs.set("ref", ref);
  qs.set("utm_source", "outchoke");
  qs.set("utm_medium", "referral");
  qs.set("utm_campaign", "board");
  return Response.redirect(`https://${id}?${qs.toString()}`, 302);
}
