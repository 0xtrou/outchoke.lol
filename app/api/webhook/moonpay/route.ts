import { store } from "@/lib/store";
import { verifyWebhook, webhookTokenSet, collectDeep, bandForPaylink } from "@/lib/moonpay";
import { bandByKey, toStored } from "@/lib/power";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The ONLY place money becomes POWER. Every call is dual-verified (bearer
 * token + raw-body HMAC) and credited idempotently by charge id via
 * `grant_pack_power` — MoonPay's 12 redelivery attempts can never double-grant.
 *
 * Payload shapes differ per webhook event type, so this stays defensive: the
 * grant only fires when (a) our server-stamped `additionalJSON` metadata is
 * present and well-formed and (b) the payload does NOT look like a
 * created/pending/expired lifecycle event. Anything ambiguous is ignored —
 * dashboard replay re-runs it safely.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();

  if (!webhookTokenSet) {
    console.error("[webhook] MOONPAY_WEBHOOK_TOKEN not configured");
    return Response.json({ error: "not configured" }, { status: 500 });
  }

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

  // Lifecycle guard: skip anything that self-identifies as not-yet-paid.
  const markers = collectDeep(payload, "eventType")
    .concat(collectDeep(payload, "type"), collectDeep(payload, "event"), collectDeep(payload, "status"))
    .filter((v): v is string => typeof v === "string");
  const nonTerminal = /created|pending|open|expired|cancel|awaiting|under_review|below_minimum/i;
  const needsConfirm = /confirm|paid|complete|settled|succeeded/i;
  if (markers.some((m) => nonTerminal.test(m) && !needsConfirm.test(m))) {
    return Response.json({ ok: true, ignored: markers[0] });
  }

  // Our server-stamped metadata is the only trust anchor.
  let meta: { kind?: string; sub?: string; band?: string } | undefined;
  for (const raw of collectDeep(payload, "additionalJSON")) {
    if (typeof raw !== "string") continue;
    try {
      const parsed = JSON.parse(raw) as typeof meta;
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
    console.warn("[webhook] missing/invalid sub in charge metadata");
    return Response.json({ ok: true, credited: false });
  }

  // Band resolves from OUR config only — a paid power value is never trusted
  // from request bodies. metadata.band is authoritative; paylink mapping is
  // the fallback.
  let band = bandByKey(String(meta.band));
  if (!band) {
    const paylinkId = collectDeep(payload, "paymentRequestId")
      .concat(collectDeep(payload, "paylinkId"))
      .find((v): v is string => typeof v === "string");
    const mapped = paylinkId ? bandForPaylink(paylinkId) : undefined;
    band = mapped ? bandByKey(mapped) : undefined;
  }
  if (!band) {
    console.warn("[webhook] no band resolvable from charge metadata");
    return Response.json({ ok: true, credited: false });
  }

  // Charge id: the idempotency key. Prefer explicit charge ids, fall back to
  // any mongo-shaped id field the payload carries.
  const idCandidates = collectDeep(payload, "chargeId")
    .concat(collectDeep(payload, "id"), collectDeep(payload, "_id"))
    .filter((v): v is string => typeof v === "string" && v.length >= 8);
  const chargeId = idCandidates[0];
  if (!chargeId) {
    console.warn("[webhook] no charge id resolvable — cannot credit safely");
    return Response.json({ ok: true, credited: false, reason: "no id" });
  }

  // Best-effort paid amount for receipts/FX only — never for power sizing.
  let paidCents = 0;
  for (const key of ["fiatValue", "amount", "value"]) {
    for (const v of collectDeep(payload, key)) {
      const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
      if (Number.isFinite(n) && n > 0 && n < 1_000_000) {
        paidCents = Math.max(paidCents, Math.round(n * 100));
      }
    }
  }

  try {
    const result = await store.grantPackPower(chargeId, sub, toStored(band.power), paidCents);
    return Response.json({ ok: true, credited: result.ok, duplicate: result.duplicate ?? false });
  } catch (err) {
    console.error("[webhook] grant failed", err);
    // 500 → MoonPay retries (12x) with the same charge id; idempotency makes
    // that safe.
    return Response.json({ error: "grant failed" }, { status: 500 });
  }
}
