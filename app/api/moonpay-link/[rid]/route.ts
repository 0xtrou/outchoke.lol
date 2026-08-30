import { store } from "@/lib/store";
import { sessionFromCookieHeader } from "@/lib/session";
import { paylinks, moonpayEnabled } from "@/lib/moonpay";
import { bandByKey } from "@/lib/power";

export const dynamic = "force-dynamic";

/**
 * Session-scoped redirect to the MoonPay (hel.io) payment page for a
 * specific credit-pack receipt.  Resolves the charge via the ledger row,
 * maps the band (label) back to the paylink ID from env, and 302s to the
 * hel.io hosted checkout — proof the settlement ran through MoonPay Commerce.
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
  if (!row || row.kind !== "pack") {
    return new Response("not found", { status: 404 });
  }

  // Resolve band → paylink ID from server env
  const band = bandByKey(row.label);
  const paylinkId = band ? paylinks[band.key] : undefined;

  // Build the moonpay/hel.io payment page URL
  const apiBase = process.env.MOONPAY_API_BASE ?? "https://api.hel.io";
  // Derive the app hostname from the API base (api.hel.io → moonpay.hel.io)
  const appHost = apiBase
    .replace(/^https?:\/\/api\./, "https://moonpay.")
    .replace(/\/+$/, "");

  let target: string;
  if (paylinkId) {
    // Charge-specific URL when we have both paylink + charge ID
    const sep = paylinkId.includes("?") ? "&" : "?";
    target = `${appHost}/pay/${paylinkId}${sep}chargeId=${encodeURIComponent(row.checkoutId)}`;
  } else if (row.checkoutId) {
    // Fallback: just the paylink root with charge ID
    target = `${appHost}/pay/${row.checkoutId}`;
  } else {
    return new Response("no payment reference", { status: 404 });
  }

  return Response.redirect(target, 302);
}
