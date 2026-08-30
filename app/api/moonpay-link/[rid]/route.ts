import { store } from "@/lib/store";
import { moonpayTransactionUrl } from "@/lib/moonpay";
import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Session-scoped redirect to the MoonPay (hel.io) transaction receipt for a
 * specific credit-pack purchase.  The URL is derived directly from the charge
 * ID stored in the ledger row — no extra table lookup needed.
 *
 * Dev:  moonpay.dev.hel.io/transactions/outgoing/{chargeId}
 * Prod: moonpay.hel.io/transactions/outgoing/{chargeId}
 *
 * Domain is auto-selected from MOONPAY_API_BASE via moonpayTransactionUrl().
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

  return Response.redirect(moonpayTransactionUrl(row.checkoutId), 302);
}
