#!/usr/bin/env node
/**
 * MoonPay webhook e2e replay — proves the credit pipeline end to end without
 * waiting for a real hel.io delivery.
 *
 * Modes (in escalating blast radius):
 *   probe    POST unsigned garbage          → expect 401 (endpoint alive, fail-closed)
 *   verify   POST signed pending event      → expect {ok:true, ignored:...}
 *            (proves bearer + HMAC + JSON pipeline WITHOUT minting anything)
 *   replay   POST signed success event      → expect {ok:true, credited:true}
 *            MINTS REAL POWER for --sub. Idempotent on charge id — safe to rerun
 *            with the same --charge-id, and the dashboard's own replay is safe too.
 *   duplicate  replay the same charge id again → expect duplicate:true (no double grant)
 *   fixture  POST a REAL captured payload verbatim (from `[webhook] capture` logs
 *            with MP_WEBHOOK_DEBUG=1) — signs the file body exactly as helio sent it.
 *            If the capture is a settled charge this CREDITS (idempotently) — pass --yes.
 *
 * Usage:
 *   node scripts/webhook-e2e.mjs --mode probe
 *   MOONPAY_WEBHOOK_TOKEN=sh_... node scripts/webhook-e2e.mjs --mode verify
 *   MOONPAY_WEBHOOK_TOKEN=sh_... node scripts/webhook-e2e.mjs --mode replay --yes \
 *     --sub <your-x-sub> --band spice [--charge-id e2e_1730000000] [--paid 5]
 *   node scripts/webhook-e2e.mjs --mode duplicate --yes ... # same --charge-id, expects no double grant
 *
 * Token comes from --token or MOONPAY_WEBHOOK_TOKEN (the shared webhook secret
 * from Vercel env / hel.io dashboard — same value signs the request).
 * Optional DB confirmation: --sb-url https://<ref>.supabase.co --sb-key <service_key>
 */
import crypto from "node:crypto";
import { parseArgs } from "node:util";

const args = parseArgs({
  options: {
    mode: { type: "string", default: "probe" },
    url: { type: "string", default: "https://outchoke.solo.engineer/api/webhook/moonpay" },
    token: { type: "string", default: process.env.MOONPAY_WEBHOOK_TOKEN ?? "" },
    sub: { type: "string", default: "" },
    band: { type: "string", default: "spice" },
    "charge-id": { type: "string", default: `e2e_${Date.now()}` },
    paid: { type: "string", default: "5" },
    yes: { type: "boolean", default: false },
    fixture: { type: "string", default: "" },
    "sb-url": { type: "string", default: "" },
    "sb-key": { type: "string", default: "" },
  },
});
const { mode, url, token, sub, band } = args.values;
const chargeId = args.values["charge-id"];
const paid = Number(args.values.paid) || 5;
const sbUrl = args.values["sb-url"];
const sbKey = args.values["sb-key"];

const ok = (label, detail = "") => { console.log(`  PASS ${label}${detail ? ` — ${detail}` : ""}`); };
const fail = (label, detail = "") => { console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`); process.exitCode = 1; };

function sign(body, secret) {
  return {
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
    "X-Signature": crypto.createHmac("sha256", secret).update(body).digest("hex"),
  };
}

async function post(body, headers) {
  const res = await fetch(url, { method: "POST", headers, body });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

/** Mirrors the real hel.io shape: event CREATED on every webhook, SUCCESS
 *  transactionStatus when settled, additionalJSON double-stringified. */
function helioPayload({ kind = "pending", sub: pSub, band: pBand, charge: pCharge, fiat }) {
  const settled = Boolean(pSub && pBand);
  const base = {
    event: kind,
    transactionStatus: settled ? "SUCCESS" : "PENDING",
    createdAt: new Date().toISOString(),
    chargeToken: pCharge,
    id: pCharge,
    transactionObject: {
      id: pCharge,
      meta: { senderPK: "E2eTestPayerWalletAddress0123456789abcdef" },
      transactionSignature: "e2e-sig-not-a-real-chain-signature",
      tokenQuote: {
        from: "USDC",
        fromAmountDecimal: String(fiat),
        to: "SOL",
        toAmountMinimal: "35000000",
      },
    },
    fiatValue: fiat,
  };
  if (settled) {
    // hel.io double-stringifies customerDetails.additionalJSON — replicate exactly.
    base.transactionObject.customerDetails = {
      additionalJSON: JSON.stringify(JSON.stringify({ kind: "power", sub: pSub, band: pBand })),
    };
  }
  return base;
}

async function main() {
  console.log(`mode=${mode} url=${url}`);

  if (mode === "probe") {
    const r = await post("{}", { "Content-Type": "application/json" });
    r.status === 401
      ? ok("endpoint fail-closed", `status=${r.status} body=${JSON.stringify(r.json)}`)
      : fail("unsigned request must be rejected", `status=${r.status} body=${JSON.stringify(r.json)}`);
  } else if (mode === "verify") {
    if (!token) return fail("missing token", "pass --token or MOONPAY_WEBHOOK_TOKEN");
    // event:"PENDING" so the deployed lifecycle guard (markers = event/type/status/eventType)
    // actually catches it — a bare transactionStatus is NOT matched by the guard.
    const body = JSON.stringify(helioPayload({ kind: "PENDING", charge: chargeId, fiat: paid }));
    const r = await post(body, sign(body, token));
    r.status === 200 && r.json?.ok && (r.json?.ignored || r.json?.reason)
      ? ok("token + HMAC + lifecycle guard", JSON.stringify(r.json))
      : fail("signed pending event should be ignored", `status=${r.status} body=${JSON.stringify(r.json)}`);
  } else if (mode === "replay" || mode === "duplicate") {
    if (!token) return fail("missing token", "pass --token or MOONPAY_WEBHOOK_TOKEN");
    if (!sub) return fail("missing --sub", "X session sub of the account to credit (6-64 [A-Za-z0-9_-])");
    if (!args.values.yes) {
      return fail("refusing to mint without --yes", `this credits REAL power (${band}) to sub=${sub} on ${url}`);
    }
    const body = JSON.stringify(helioPayload({ kind: "CREATED", sub, band, charge: chargeId, fiat: paid }));
    const r = await post(body, sign(body, token));
    const expectDuplicate = mode === "duplicate";
    const good = r.status === 200 && r.json?.ok && r.json?.credited === true &&
      (expectDuplicate ? r.json.duplicate === true : true);
    good
      ? ok(expectDuplicate ? "idempotent — no double grant" : "credited end to end", JSON.stringify(r.json))
      : fail("replay did not credit as expected", `status=${r.status} body=${JSON.stringify(r.json)}`);

    if (good && sbUrl && sbKey) {
      const res = await fetch(`${sbUrl}/rest/v1/receipts?kind=eq.pack&order=seq.desc&limit=1`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
      });
      const rows = await res.json().catch(() => []);
      const row = Array.isArray(rows) ? rows[0] : null;
      row
        ? ok("ledger head", `seq=${row.seq} payload=${JSON.stringify(row.payload).slice(0, 220)}`)
        : fail("could not read ledger head", JSON.stringify(rows).slice(0, 200));
    }
  } else if (mode === "fixture") {
    if (!token) return fail("missing token", "pass --token or MOONPAY_WEBHOOK_TOKEN");
    if (!args.values.fixture) return fail("missing --fixture", "path to captured payload (raw log line or pure JSON)");
    const fs = await import("node:fs");
    const raw = fs.readFileSync(args.values.fixture, "utf8");
    const body = raw.slice(raw.indexOf("{")); // tolerate a pasted `[webhook] capture ` log line
    let parsed = null;
    try { parsed = JSON.parse(body); } catch { return fail("fixture is not valid JSON", args.values.fixture); }
    const settled = JSON.stringify(parsed).match(/"transactionStatus"\s*:\s*"(SUCCESS|SETTLED|CONFIRMED|COMPLETED)"/i);
    console.log(`  fixture chargeToken/ids: ${[parsed.chargeToken, parsed.id].filter(Boolean).join(", ") || "none"}`);
    if (settled && !args.values.yes) {
      return fail("fixture looks SETTLED — replaying will credit", "rerun with --yes (idempotent on charge id)");
    }
    const r = await post(body, sign(body, token));
    r.status === 200 && r.json?.ok
      ? ok("captured payload replayed", JSON.stringify(r.json))
      : fail("fixture replay failed", `status=${r.status} body=${JSON.stringify(r.json)}`);
  } else {
    return fail("unknown mode", mode);
  }

  console.log(
    process.exitCode
      ? "\nFAILED — check Vercel runtime logs for the matching `[webhook]` line."
      : "\nDONE — every step green."
  );
}

await main();
