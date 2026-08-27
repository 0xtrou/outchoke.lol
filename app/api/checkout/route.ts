import { rateLimit, clientIp } from "@/lib/ratelimit";
import { createTopupCheckout, originFrom, polarEnabled, products } from "@/lib/polar";
import { bandByKey } from "@/lib/power";
import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Create a POWER top-up checkout. The client sends only which size it wants —
 * prices live in Polar products, identity rides the server-verified session.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("topup", ip, 10, 60))) {
    return Response.json({ error: "too hot. wait a minute." }, { status: 429 });
  }
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in with x first", code: "login" }, { status: 401 });
  }

  let body: { band?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }

  const band = bandByKey(String(body.band ?? ""));
  if (!band) return Response.json({ error: "unknown power size" }, { status: 400 });

  try {
    if (!polarEnabled) {
      return Response.json({ error: "top-ups not configured" }, { status: 503 });
    }
    if (!products[band.key]) {
      return Response.json({ error: "that size has no product configured" }, { status: 500 });
    }
    const co = await createTopupCheckout({
      band: band.key,
      sub: session.sub,
      origin: originFrom(req),
    });
    return Response.json({ url: co.url });
  } catch (err) {
    console.error("[topup]", err);
    return Response.json({ error: "checkout failed. try again." }, { status: 500 });
  }
}
