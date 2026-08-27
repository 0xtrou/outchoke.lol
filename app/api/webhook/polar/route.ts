import { store } from "@/lib/store";
import { verifyWebhook, webhookSecretSet, bandForProduct } from "@/lib/polar";
import { BANDS, bandByKey, toStored } from "@/lib/power";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PolarCheckout {
  id: string;
  status: string;
  amount?: number; // cents
  product_id?: string;
  product_price_id?: string;
  metadata?: Record<string, string>;
}

/**
 * The ONLY place money becomes POWER. Every call is signature-verified
 * (Standard Webhooks) and credited idempotently by checkout id via
 * `grant_pack_power` — Polar retries can never double-grant.
 */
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

  // Delivery latency check — the number to watch when a success page feels slow.
  const whTs = Number(req.headers.get("webhook-timestamp"));
  if (Number.isFinite(whTs) && whTs > 0) {
    const lagSec = Math.round(Date.now() / 1000 - whTs);
    if (lagSec > 5) console.warn(`[webhook] SLOW delivery: ${lagSec}s behind Polar dispatch`);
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

  // Power grants key on the SERVER-side session sub stamped at checkout time.
  const sub = String(co.metadata?.sub ?? "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(sub)) {
    console.warn("[webhook] missing/invalid sub on checkout:", co.id);
    return Response.json({ ok: true, credited: false });
  }

  // Band resolves from OUR config only: server-written metadata, then the
  // product mapping. A paid power value is never trusted from request bodies.
  const band =
    (co.metadata?.band ? bandByKey(co.metadata.band) : undefined) ??
    (() => {
      const k = bandForProduct(co.product_price_id ?? "") ?? bandForProduct(co.product_id ?? "");
      return k ? BANDS.find((b) => b.key === k) : undefined;
    })();
  if (!band) {
    console.warn("[webhook] no band resolvable for checkout:", co.id);
    return Response.json({ ok: true, credited: false });
  }

  try {
    const result = await store.grantPackPower(
      co.id,
      sub,
      toStored(band.power),
      Number.isFinite(co.amount) ? Math.max(0, Math.round(Number(co.amount))) : 0
    );
    return Response.json({ ok: true, credited: result.ok, duplicate: result.duplicate ?? false });
  } catch (err) {
    console.error("[webhook] grant failed", err);
    // 500 → Polar retries with the same checkout id; idempotency makes that safe.
    return Response.json({ error: "grant failed" }, { status: 500 });
  }
}
