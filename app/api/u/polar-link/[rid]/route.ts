import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { resolvePolarPortalUrl } from "@/lib/polar";

export const dynamic = "force-dynamic";

/**
 * Paid transactions route straight to the POLAR CUSTOMER PORTAL in a new
 * tab (the ledger UI opens it with target=_blank): ownership is verified
 * against our ledger first, then the destination resolves server-side with
 * our confidential token. We never interpose ourselves after payment —
 * Polar owns the post-checkout experience and redirects back to the app
 * itself. Only when Polar cannot serve anything does this surface an error
 * the console renders inline.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ rid: string }> }
) {
  // Auth semantics: 401 without a session, 404 for anything not owned by the
  // session. "Not found" carries no existence signal — ever.
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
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

  const url = await resolvePolarPortalUrl(row.checkoutId);
  if (!url) {
    // Polar can no longer serve this transaction (expired/purged or hosted in
    // an org this deployment does not point at). Our own formal document covers
    // every field the customer needs — far better than a dead error page.
    return Response.redirect(new URL(`/console/receipt/${row.rid}`, req.url), 302);
  }
  return Response.redirect(url, 302);
}
