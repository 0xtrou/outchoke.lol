import { store } from "@/lib/store";
import { verifyWebhook, webhookTokenSet, collectDeep, bandForPaylink } from "@/lib/moonpay";
import { bandByKey, toStored } from "@/lib/power";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The ONLY place money becomes POWER. Every call is verified:
 *
 *   1. Bearer token match (shared secret) + HMAC-SHA256 over RAW body (timing-safe)
 *   2. Lifecycle guard — anything self-identifying as pending/expired/etc. is ignored
 *   3. Charge id — chargeToken (what hel.io echoes) or any id-shaped field
 *   4. Settlement gate — a present transactionStatus MUST be terminal
 *      (SUCCESS/SETTLED/…); ambiguous or pending = no credit
 *   5. Timestamp freshness — payloads older than 24h are ignored
 *   6. Band resolved from OUR server-stamped additionalJSON metadata only
 *   7. Power amount from OUR band config, NEVER from the request body
 *   8. Idempotent by charge id — hel.io redelivery can never double-grant
 *
 * Hel.io webhook payload:
 *   { event: "CREATED", transactionObject: { meta: { senderPK, ... } } }
 *   additionalJSON is double-stringified by hel.io.
 *   "CREATED" means payment succeeded (hel.io naming).
 *
 * Every non-credit exit logs a `[webhook]` line with its reason — a missing
 * credit must always be explainable from Vercel runtime logs alone.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();

  // Payload capture window: set MP_WEBHOOK_DEBUG=1 in Vercel while debugging a
  // delivery, remove when done (logs carry payer wallet/email — not for always-on).
  if (process.env.MP_WEBHOOK_DEBUG === "1") {
    console.log("[webhook] capture", rawBody.slice(0, 8000));
  }

  if (!webhookTokenSet) {
    console.error("[webhook] MOONPAY_WEBHOOK_TOKEN not configured — delivery rejected");
    return Response.json({ error: "not configured" }, { status: 500 });
  }

  // Layer 1+2: bearer token + HMAC signature
  const verified = verifyWebhook(rawBody, req.headers);
  if (!verified.ok) {
    console.warn("[webhook] rejected:", verified.error, `bytes=${rawBody.length}`);
    return Response.json({ error: verified.error }, { status: verified.status });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    console.warn("[webhook] rejected: bad json", `bytes=${rawBody.length}`);
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  // Lifecycle guard: skip non-terminal events
  const markers = collectDeep(payload, "eventType")
    .concat(collectDeep(payload, "type"), collectDeep(payload, "event"), collectDeep(payload, "status"))
    .filter((v): v is string => typeof v === "string");
  const skip = /pending|open|expired|cancel|awaiting|under_review|below_minimum|failed/i;
  if (markers.some((m) => skip.test(m))) {
    console.warn("[webhook] ignored: lifecycle marker", JSON.stringify(markers.slice(0, 4)));
    return Response.json({ ok: true, ignored: markers[0] });
  }

  // Layer 3: charge id — chargeToken is what hel.io echoes back and what the
  // buyer-facing charge page URL carries; legacy field names stay as fallbacks.
  const idCandidates = collectDeep(payload, "chargeToken")
    .concat(collectDeep(payload, "chargeId"))
    .concat(collectDeep(payload, "id"), collectDeep(payload, "_id"))
    .filter((v): v is string => typeof v === "string" && v.length >= 8);
  const chargeId = idCandidates[0];
  if (!chargeId) {
    console.warn("[webhook] no charge id — payload carried no chargeToken/chargeId/id field");
    return Response.json({ ok: true, credited: false, reason: "no id" });
  }

  // transactionStatus is helio's truthful lifecycle field — event names lie
  // ("CREATED" fires on settled payments). If the payload carries one and NONE
  // of its values is terminal, money has not moved: never credit. Payloads
  // without any transactionStatus fall through (legacy shape, credited before).
  const txnStatuses = collectDeep(payload, "transactionStatus")
    .filter((v): v is string => typeof v === "string");
  if (txnStatuses.length > 0) {
    const terminal = /success|settled|complete|paid|confirmed|succeeded/i;
    if (!txnStatuses.some((s) => terminal.test(s))) {
      console.warn("[webhook] ignored: no terminal transactionStatus", JSON.stringify(txnStatuses.slice(0, 3)), chargeId);
      return Response.json({ ok: true, credited: false, reason: "not settled" });
    }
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
      console.warn("[webhook] ignored: stale payload", `${Math.round(age / 3_600_000)}h old`, chargeId);
      return Response.json({ ok: true, credited: false, reason: "stale" });
    }
  }

  // Our server-stamped metadata is the only trust anchor
  let meta: { kind?: string; sub?: string; band?: string } | undefined;
  const additional = collectDeep(payload, "additionalJSON");
  for (const raw of additional) {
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
  if (!meta) {
    console.warn(
      "[webhook] ignored: no attributable metadata",
      chargeId,
      `additionalJSON_fields=${additional.length}`,
      JSON.stringify(markers.slice(0, 2))
    );
    return Response.json({ ok: true, credited: false, reason: "no metadata" });
  }

  const sub = String(meta.sub);
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(sub)) {
    console.warn("[webhook] ignored: invalid sub", `len=${sub.length}`, chargeId);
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
    if (!band) {
      console.warn("[webhook] ignored: no band resolvable", chargeId, `meta.band=${String(meta.band)}`, `paylink=${paylinkId ?? "none"}`);
      return Response.json({ ok: true, credited: false });
    }
  }

  // Best-effort paid amount (display only, NEVER for power)
  let paidCents = 0;
  for (const key of ["fiatValue", "fiatAmount", "paymentAmount", "sourceAmount", "amount", "value"]) {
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

    // Billing email from the checkout the sub initiated — receipt/reconciliation
    // contact (users.moonpay_email), NOT marketing consent. Best-effort, never
    // logged, never blocks the grant response.
    const buyerEmail = collectDeep(payload, "email")
      .concat(collectDeep(payload, "customerEmail"))
      .filter((v): v is string => typeof v === "string" && v.includes("@"))[0];
    if (buyerEmail) {
      store.upsertUserBillingEmail(sub, buyerEmail).catch((err) =>
        console.error("[webhook] billing email upsert failed", err)
      );
    }

    if (result.ok && !result.duplicate) {
      console.log("[webhook] credited", chargeId, `rid=${result.rid ?? "?"}`, `band=${band.key}`, `paidCents=${paidCents}`);
    } else {
      console.log("[webhook] duplicate skipped", chargeId, `band=${band.key}`);
    }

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
    console.error("[webhook] grant failed", chargeId, `band=${band.key}`, err);
    return Response.json({ error: "grant failed" }, { status: 500 });
  }
}
