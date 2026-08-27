import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { resolveCheckoutUrl } from "@/lib/polar";

export const dynamic = "force-dynamic";

/**
 * Paid transactions link to Polar's own hosted invoice view: ownership is
 * verified against the ledger first, then the checkout's live URL resolves
 * server-side with our confidential token and hands off via 302. Unresolvable
 * (expired/purged on Polar's side) falls back to our printable receipt page.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ rid: string }> }
) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.redirect(new URL("/console", req.url), 302);
  }
  if (!(await rateLimit("polarlink", clientIp(req), 20, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const { rid: ridRaw } = await ctx.params;
  if (!/^\d{1,12}$/.test(ridRaw)) {
    return Response.json({ error: "bad id" }, { status: 400 });
  }
  const row = await store.powerLedgerRow(session.sub, Number(ridRaw)).catch(() => null);
  if (!row || row.kind !== "pack" || !row.checkoutId) {
    return Response.json({ error: "not a paid transaction" }, { status: 404 });
  }

  const url = await resolveCheckoutUrl(row.checkoutId);
  if (url) {
    return Response.redirect(url, 302);
  }
  // Polar no longer serves this checkout — our formal printable document covers it.
  return Response.redirect(new URL(`/console/receipt/${row.rid}`, req.url), 302);
}
