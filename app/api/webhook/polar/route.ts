import { store } from "@/lib/store";
import { verifyWebhook, webhookSecretSet, tierForProduct } from "@/lib/polar";
import { tierByKey } from "@/lib/tiers";
import { sanitizeName, sanitizeClientId, validDomain, stripEmoji } from "@/lib/validate";
import { donorKey } from "@/lib/donor";
import { ANON_ALIAS_RE } from "@/lib/anon";
import { after } from "next/server";
import { pingIndexNow, receiptUrl } from "@/lib/indexnow";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PolarCheckout {
  id: string;
  status: string;
  amount?: number; // cents
  product_id?: string;
  product_price_id?: string; // POLAR_PRODUCTS maps tier → price id
  customer_email?: string;
  metadata?: Record<string, string>;
}

/**
 * The ONLY place money becomes pumps. Every call is signature-verified
 * (Standard Webhooks) and credited idempotently by checkout id, so Polar
 * retries can never double-count. Client requests can never reach this
 * state by design.
 */
function donorKeyFor(co: PolarCheckout): string {
  const email = co.customer_email?.trim().toLowerCase();
  return email ? donorKey(email) : "";
}

/** Pseudonymous anon tag minted server-side at checkout time. Metadata is
 *  request-adjacent, so it is re-validated here against the strict format;
 *  anything else means "no tag" and the projection falls back to its own
 *  derivation. Email-mask display strings are gone for good. */
function uidFor(co: PolarCheckout): string {
  const uid = String(co.metadata?.uid ?? "").trim();
  return ANON_ALIAS_RE.test(uid) ? uid : "";
}

export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!webhookSecretSet) {
    console.error("[webhook] POLAR_WEBHOOK_SECRET not configured");
    return Response.json({ error: "not configured" }, { status: 500 });
  }

  const verified = verifyWebhook(rawBody, req.headers);
  if (!verified.ok) {
    console.warn("[webhook] rejected:", verified.error);
    return Response.json({ error: verified.error }, { status: verified.status });
  }

  // Delivery latency: Polar stamps dispatch time (Standard Webhooks
  // `webhook-timestamp`). This delta is the TRUE webhook travel time —
  // the number to check whenever a success page feels slow.
  const whTs = Number(req.headers.get("webhook-timestamp"));
  if (Number.isFinite(whTs) && whTs > 0) {
    const lagSec = Math.round(Date.now() / 1000 - whTs);
    if (lagSec > 5) console.warn(`[webhook] SLOW delivery: ${lagSec}s behind Polar dispatch`);
    else console.log(`[webhook] delivery lag: ${lagSec}s`);
  }

  let envelope: { type?: string; data?: PolarCheckout };
  try {
    envelope = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  const type = envelope.type ?? "";
  if (type !== "checkout.updated" && type !== "checkout.created") {
    return Response.json({ ok: true, ignored: type });
  }

  const co = envelope.data;
  if (!co?.id || co.status !== "succeeded") {
    return Response.json({ ok: true, ignored: co?.status });
  }

  const projectId = co.metadata?.projectId ?? "";
  if (!projectId || !(await store.projectExists(projectId))) {
    // Unknown project: acknowledge so Polar stops retrying, but never credit.
    console.warn("[webhook] unknown projectId:", projectId, "checkout:", co.id);
    return Response.json({ ok: true, credited: false });
  }

  // Amount is taken from OUR tier config (server-written metadata / product
  // mapping), never trusted from the request body alone. Polar product price
  // must equal the tier amount by setup contract.
  // map keys are PRICE ids — prefer the price id, fall back to our own checkout metadata
  const tierKey =
    tierForProduct(co.product_price_id ?? "") ??
    tierForProduct(co.product_id ?? "") ??
    co.metadata?.tier ??
    "";
  const tier = tierByKey(tierKey);
  const amountCents = tier
    ? tier.amount * 100
    : Number.isFinite(co.amount)
      ? Math.max(1, Math.round(Number(co.amount)))
      : 0;
  if (!amountCents) {
    console.warn("[webhook] no amount resolvable for checkout:", co.id);
    return Response.json({ ok: true, credited: false });
  }

  try {
    const result = await store.creditVote({
      projectId,
      amountCents,
      tier: tier?.key ?? "spice",
      name: sanitizeName(co.metadata?.name),
      forClient: sanitizeClientId(co.metadata?.clientId),
      ref: validDomain(co.metadata?.ref) ?? undefined,
      message: stripEmoji(co.metadata?.message ?? "")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .trim()
        .slice(0, 160) || undefined,
      // Rating rides metadata but is NOT enforced here: checkouts paid
      // before the star-rating deploy carry none, and failing to credit a
      // real payment over a missing star would be theft. The requirement
      // lives at the checkout gate instead.
      rating: (() => {
        const n = Math.round(Number(co.metadata?.rating ?? 0));
        return n >= 1 && n <= 5 ? n : undefined;
      })(),
      donorKey: donorKeyFor(co),
      uid: uidFor(co),
      avatar: (co.metadata?.avatar ?? "").startsWith("https://pbs.twimg.com/profile_images/") &&
        (co.metadata?.avatar ?? "").length <= 300
        ? co.metadata?.avatar ?? ""
        : "",
      idempotencyKey: co.id,
    });
    if (result.ok && !result.duplicate) {
      after(async () => {
        try {
          const credit = await store.lookupCredit(co.id);
          if (credit?.rid) await pingIndexNow([receiptUrl("vote", credit.rid)]);
        } catch (err) {
          console.error("[indexnow]", err);
        }
      });
    }
    return Response.json({ ok: true, credited: result.ok, duplicate: result.duplicate ?? false });
  } catch (err) {
    console.error("[webhook] credit failed", err);
    // 500 → Polar retries with the same checkout id; idempotency makes that safe.
    return Response.json({ error: "credit failed" }, { status: 500 });
  }
}
