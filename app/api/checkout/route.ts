import { rateLimit, clientIp } from "@/lib/ratelimit";
import { createTopupCheckout, originFrom, moonpayEnabled, paylinks } from "@/lib/moonpay";
import { bandByKey } from "@/lib/power";
import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Create a POWER top-up charge. The client sends only which pack it wants —
 * prices live in MoonPay Commerce paylinks, identity rides the server-verified
 * session. Returns the charge page URL plus the charge id so the success page
 * can poll the ledger even when the redirect arrives bare.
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
  if (!band) return Response.json({ error: "unknown credit pack" }, { status: 400 });

  try {
    if (!moonpayEnabled) {
      return Response.json({ error: "top-ups not configured" }, { status: 503 });
    }
    if (!paylinks[band.key]) {
      return Response.json({ error: "that pack has no checkout configured" }, { status: 500 });
    }
    const co = await createTopupCheckout({
      band: band.key,
      sub: session.sub,
      origin: originFrom(req),
    });
    // Persist charge→pageUrl mapping for moonpay receipt link resolution
    if (co.url && co.id) {
      store.storeChargeUrl(co.id, co.url).catch((err) =>
        console.error("[topup] failed to store charge url", err)
      );
    }
    return Response.json({ url: co.url, co: co.id });
  } catch (err) {
    console.error("[topup]", err);
    return Response.json({ error: "checkout failed. try again." }, { status: 500 });
  }
}
