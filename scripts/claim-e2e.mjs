#!/usr/bin/env node
/**
 * Welcome-claim e2e — proves the once-per-account 100 POWER signup claim
 * end to end against a live environment.
 *
 * Ladder:
 *   1. POST /api/power/claim WITHOUT a session        → expect 401 (fail-closed)
 *   2. GET  /api/auth/me with your session cookie     → expect identity (session valid)
 *   3. POST /api/power/claim with the cookie          → expect granted:100
 *      (or alreadyClaimed:true if this account claimed before — also fine)
 *   4. POST /api/power/claim AGAIN                    → MUST be alreadyClaimed:true
 *      (the claim-once proof; second identical response = DB unique index held)
 *   5. optional --sb-url/--sb-key: ledger check — exactly one kind='grant'
 *      payload.id='signup' row for the sub, stored power 1000 (= 100 display PWR)
 *
 * Usage:
 *   node scripts/claim-e2e.mjs                          # step 1 only (no secret needed)
 *   node scripts/claim-e2e.mjs --cookie '<value of ock_session cookie>'
 *   node scripts/claim-e2e.mjs --cookie '...' --sb-url https://<ref>.supabase.co --sb-key <service_key>
 *
 * The cookie value comes from browser devtools → Application → Cookies →
 * `ock_session` on the site. Non-destructive: at most it claims your own
 * welcome credit; every later run exercises the already-claimed path.
 */
import { parseArgs } from "node:util";

const args = parseArgs({
  options: {
    base: { type: "string", default: "https://outchoke.solo.engineer" },
    cookie: { type: "string", default: "" },
    sub: { type: "string", default: "" },
    "sb-url": { type: "string", default: "" },
    "sb-key": { type: "string", default: "" },
  },
});
const { base, cookie } = args.values;
const sbUrl = args.values["sb-url"];
const sbKey = args.values["sb-key"];
const cookieHeader = cookie && !cookie.includes("ock_session=") ? `ock_session=${cookie}` : cookie;

const ok = (label, detail = "") => { console.log(`  PASS ${label}${detail ? ` — ${detail}` : ""}`); };
const fail = (label, detail = "") => { console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`); process.exitCode = 1; };

async function call(path, extraHeaders = {}) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

async function main() {
  console.log(`base=${base}`);

  // 1. fail-closed without a session
  const anon = await call("/api/power/claim");
  anon.status === 401
    ? ok("claim fail-closed without session", `status=${anon.status} body=${JSON.stringify(anon.json)}`)
    : fail("unauthenticated claim must 401", `status=${anon.status} body=${JSON.stringify(anon.json)}`);

  if (!cookieHeader) {
    console.log("\nNo --cookie given — session steps skipped.");
    console.log("Grab the `ock_session` cookie from browser devtools and rerun with --cookie '<value>'.");
    return;
  }
  const headers = { cookie: cookieHeader };

  // 2. session is valid — /api/auth/me returns {user:{handle,name,avatar,
  //    signupGrantClaimed}} (no sub), so a non-null user object = valid cookie
  const me = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieHeader } });
  let meJson = null;
  try { meJson = await me.json(); } catch { /* */ }
  const user = meJson?.user ?? null;
  me.ok && user
    ? ok("session valid", `handle=${user.handle ?? "?"} signupGrantClaimed=${user.signupGrantClaimed ?? "?"}`)
    : fail("session cookie rejected by /api/auth/me", `status=${me.status} body=${JSON.stringify(meJson).slice(0, 140)}`);

  // 3. first claim — fresh grant or already-claimed, both acceptable
  const c1 = await call("/api/power/claim", headers);
  const firstFresh = c1.json?.ok === true && c1.json?.granted === 100;
  const firstDup = c1.json?.alreadyClaimed === true;
  (c1.status === 200 && (firstFresh || firstDup))
    ? ok(firstFresh ? "claimed 100 POWER" : "account already claimed (enforcement path)", JSON.stringify(c1.json))
    : fail("first claim responded unexpectedly", `status=${c1.status} body=${JSON.stringify(c1.json)}`);

  // 4. second claim — MUST be alreadyClaimed, never a second grant
  const c2 = await call("/api/power/claim", headers);
  c2.status === 200 && c2.json?.alreadyClaimed === true && (c2.json?.granted === 0 || c2.json?.granted == null)
    ? ok("claim-once enforced — second claim granted nothing", JSON.stringify(c2.json))
    : fail("second claim must be alreadyClaimed", `status=${c2.status} body=${JSON.stringify(c2.json)}`);

  // 5. optional ledger confirmation — needs --sub (the X account id)
  const sub = args.values.sub;
  if (sbUrl && sbKey && sub) {
    const res = await fetch(
      `${sbUrl}/rest/v1/receipts?kind=eq.grant&payload->>id=eq.signup&payload->>sub=eq.${sub}&select=seq,payload`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    const rows = await res.json().catch(() => []);
    const single = Array.isArray(rows) && rows.length === 1;
    const powerOk = single && Number(rows[0].payload?.power) === 1000;
    single && powerOk
      ? ok("ledger: exactly one signup grant, 1000 stored (= 100 POWER)", `seq=${rows[0].seq}`)
      : fail("ledger check failed", `rows=${Array.isArray(rows) ? rows.length : "?"} body=${JSON.stringify(rows).slice(0, 160)}`);
  }

  console.log(process.exitCode ? "\nFAILED — see Vercel logs `[power:claim]` for server errors." : "\nDONE — welcome claim verified end to end.");
}

await main();
