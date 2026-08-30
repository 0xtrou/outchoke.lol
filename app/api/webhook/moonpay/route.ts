import { store } from "@/lib/store";
import { verifyWebhook, webhookTokenSet, collectDeep, bandForPaylink } from "@/lib/moonpay";
import { bandByKey, toStored } from "@/lib/power";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The ONLY place money becomes POWER. Every call is multi-verified:
 *
 *   1. Bearer token match (shared secret)
 *   2. HMAC-SHA256 signature over raw body (timing-safe)
 *   3. Charge provenance — chargeId MUST exist in our charge_urls table
 *      (provenance: created by our /api/checkout, never by external actors)
 *   4. Timestamp freshness — reject payloads older than 24h
 *   5. Band resolved from OUR server-stamped metadata only
 *   6. Power amount from OUR band config, NEVER from the request body
 *   7. Idempotent by chargeId — hel.io redelivery can never double-grant
 *
 * Hel.io webhook payload:
 *   { event: "CREATED", transactionObject: { meta: { senderPK, ... } } }
 *   additionalJSON is double-stringified by hel.io.
 *   "CREATED" means payment succeeded (hel.io naming).
 */
export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!webhookTokenSet) {
    console.error("[webhook] MOONPAY_WEBHOOK_TOKEN not configured");
    return Response.json({ error: "not configured" }, { status: 500 });
  }

  // Layer 1+2: bearer token + HMAC signature
  const verified = verifyWebhook(rawBody, req.headers);
  if (!verified.ok) {
    console.warn("[webhook] rejected:", verified.error);
    return Response.json({ error: verified.error }, { status: verified.status });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  // Lifecycle guard: skip non-terminal events
  const markers = collectDeep(payload, "eventType")
    .concat(collectDeep(payload, "type"), collectDeep(payload, "event"), collectDeep(payload, "status"))
    .filter((v): v is string => typeof v === "string");
  const skip = /pending|open|expired|cancel|awaiting|under_review|below_minimum|failed/i;
  if (markers.some((m) => skip.test(m))) {
    return Response.json({ ok: true, ignored: markers[0] });
  }

  // Layer 3: charge provenance — must exist in our charge_urls table
  const idCandidates = collectDeep(payload, "chargeId")
    .concat(collectDeep(payload, "id"), collectDeep(payload, "_id"))
    .filter((v): v is string => typeof v === "string" && v.length >= 8);
  const chargeId = idCandidates[0];
  if (!chargeId) {
    console.warn("[webhook] no charge id");
    return Response.json({ ok: true, credited: false, reason: "no id" });
  }

  const chargeExists = await store.verifyChargeExists(chargeId);
  if (!chargeExists) {
    console.error("[webhook] FORGED: chargeId not in our system", chargeId);
    return Response.json({ error: "unknown charge" }, { status: 404 });
  }

  // Layer 4: timestamp freshness (24h)
  const timestamps = collectDeep(payload, "createdAt")
    .concat(collectDeep(payload, "timestamp"))
    .filter((v): v is string => typeof v === "string")
    .map((s) => new Date(s).getTime())
    .filter((t) => Number.isFinite(t));
  if (timestamps.length > 0) {
    const age = Date.now() - timestamps[0];
    if (age > 86_400_000) {
      console.warn("[webhook] stale payload, age:", Math.round(age / 3_600_000), "h");
      return Response.json({ ok: true, credited: false, reason: "stale" });
    }
  }

  // Our server-stamped metadata is the only trust anchor
  let meta: { kind?: string; sub?: string; band?: string } | undefined;
  for (const raw of collectDeep(payload, "additionalJSON")) {
    if (typeof raw !== "string") continue;
    try {
      let parsed = JSON.parse(raw) as typeof meta;
      if (typeof parsed === "string") {
        try { parsed = JSON.parse(parsed) as typeof meta; } catch { continue; }
      }
      if (parsed?.kind === "power" && parsed.sub && parsed.band) {
        meta = parsed;
        break;
      }
    } catch {
      /* not ours */
    }
  }
  if (!meta) return Response.json({ ok: true, credited: false, reason: "no metadata" });

  const sub = String(meta.sub);
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(sub)) {
    console.warn("[webhook] invalid sub");
    return Response.json({ ok: true, credited: false });
  }

  // Layer 5: band from OUR config only
  let band = bandByKey(String(meta.band));
  if (!band) {
    const paylinkId = collectDeep(payload, "paymentRequestId")
      .concat(collectDeep(payload, "paylinkId"))
      .find((v): v is string => typeof v === "string");
    const mapped = paylinkId ? bandForPaylink(paylinkId) : undefined;
    band = mapped ? bandByKey(mapped) : undefined;
  }
  if (!band) {
    console.warn("[webhook] no band resolvable");
    return Response.json({ ok: true, credited: false });
  }

  // Best-effort paid amount (display only, NEVER for power)
  let paidCents = 0;
  for (const key of ["fiatValue", "amount", "value"]) {
    for (const v of collectDeep(payload, key)) {
      const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
      if (Number.isFinite(n) && n > 0 && n < 1_000_000) {
        paidCents = Math.max(paidCents, Math.round(n * 100));
      }
    }
  }

  // Extract on-chain details for receipt enrichment
  const senderPK = collectDeep(payload, "senderPK")
    .filter((v): v is string => typeof v === "string" && v.length > 10)[0] ?? "";
  const txSig = collectDeep(payload, "transactionSignature")
    .filter((v): v is string => typeof v === "string")[0] ?? "";

  const tokenQuotes = collectDeep(payload, "tokenQuote")
    .filter((v): v is Record<string, unknown> => v !== null && typeof v === "object");
  const quote = tokenQuotes[0] as Record<string, unknown> | undefined;
  const fromToken = String(quote?.from ?? "");
  const fromAmount = String(quote?.fromAmountDecimal ?? "");
  const toToken = String(quote?.to ?? "");
  const toAmount = String(quote?.toAmountMinimal ?? "");

  // Layer 6+7: idempotent grant + receipt enrichment
  try {
    const result = await store.grantPackPower(chargeId, sub, toStored(band.power), paidCents);

    // Enrich receipt with on-chain details on first credit only
    if (result.ok && !result.duplicate && result.rid) {
      store.enrichPackReceipt(
        result.rid, senderPK, txSig,
        fromToken, fromAmount, toToken, toAmount
      ).catch((err) =>
        console.error("[webhook] receipt enrichment failed", err)
      );
    }

    return Response.json({
      ok: true,
      credited: result.ok,
      duplicate: result.duplicate ?? false,
    });
  } catch (err) {
    console.error("[webhook] grant failed", err);
    return Response.json({ error: "grant failed" }, { status: 500 });
  }
}
