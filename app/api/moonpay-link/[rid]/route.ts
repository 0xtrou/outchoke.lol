import { store } from "@/lib/store";
import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Session-scoped redirect to the MoonPay (hel.io) charge page for a
 * specific credit-pack receipt.  Looks up the stored pageUrl by charge ID
 * and 302s to the hel.io hosted payment page.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ rid: string }> }
) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return new Response("sign in", { status: 401 });
  }

  const { rid: ridRaw } = await params;
  if (!/^\d{1,12}$/.test(ridRaw)) {
    return new Response("bad rid", { status: 400 });
  }
  const rid = Number(ridRaw);

  const row = await store.powerLedgerRow(session.sub, rid).catch(() => null);
  if (!row || row.kind !== "pack" || !row.checkoutId) {
    return new Response("not a paid transaction", { status: 404 });
  }

  const pageUrl = await store.resolveChargeUrl(row.checkoutId);
  if (!pageUrl) {
    // Charge was created before we started storing URLs — fall back
    // to our own formal receipt document.
    return Response.redirect(new URL(`/console/receipt/${row.rid}`, req.url), 302);
  }

  return Response.redirect(pageUrl, 302);
}
