# Deploying on Cloudflare Workers (current)

outchoke runs on Cloudflare Workers through `@opennextjs/cloudflare`; it no
longer deploys from Vercel. Config: `wrangler.jsonc`, `open-next.config.ts`,
and `worker.ts` (wraps the OpenNext worker and runs the daily janitor cron,
`POST /api/worker` at 03:00 UTC, which used to be a Vercel cron).

```bash
# once: server secrets (values live in the old Vercel project)
for k in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY AUTH_SECRET X_CLIENT_ID X_CLIENT_SECRET \
         MOONPAY_API_KEY MOONPAY_API_SECRET MOONPAY_WEBHOOK_TOKEN MOONPAY_PAYLINKS \
         WORKER_SECRET INDEXNOW_KEY; do npx wrangler secret put $k; done
# optional: DIRECT_PG_URL or SUPABASE_DB_PASSWORD + SUPABASE_REGION (realtime bus), MOONPAY_API_BASE

npm run deploy     # builds with NEXT_PUBLIC_APP_URL=https://outchoke.solo.engineer, then deploys
npm run preview    # same build, served locally by workerd
```

Pages that prerender at build read Supabase, so keep the same secrets in
`.env.production.local` (gitignored) on the machine that builds.

Domain: `outchoke.solo.engineer` is a Workers custom domain on the
solo.engineer zone. The X app must list
`https://outchoke.solo.engineer/api/auth/x/callback` as a callback URL, and
MoonPay webhooks must point at `https://outchoke.solo.engineer/api/webhook/moonpay`.

The Vercel notes below are kept for history.

---

# DEPLOYMENT_GUIDE.md — Operational Runbook

> Extends AGENTS.md (architecture) and .env.example (env reference). This file covers
> operations, troubleshooting, incident response, and rollback procedures.
>
> **BEFORE TOUCHING ANYTHING**: read .env.example for the full env var spec.

---

## 1. Pre-Deploy Checklist

Before every production deploy, verify:

- [ ] `bunx tsc --noEmit` passes (typecheck gate)
- [ ] `npm run build` succeeds locally or on sandbox
- [ ] No new env vars introduced without updating this guide AND .env.example
- [ ] Git is clean: `git status` shows only intended changes
- [ ] Vercel project is `outchoke` (not an orphan): `vercel ls` confirms

## 2. Deploy Methods

### 2a. CLI deploy (fastest, from sandbox)

```bash
cd /root/workspace/outchoke.lol
VERCEL_TOKEN=vcp_... vercel --prod --yes   # token from the owner — NEVER commit the real value
```

Vercel auto-aliases `outchoke.vercel.app` and `www.outchoke.lol` to the new deployment.
No manual alias step needed.

### 2b. Git push (auto-deploy via Vercel integration)

```bash
git push origin main
```

Vercel's GitHub integration picks up the push and deploys. Slightly slower than CLI
(queued behind other projects) but requires no token handling.

### 2c. Rollback

```bash
# List recent deployments
VERCEL_TOKEN=... vercel ls

# Redeploy a previous deployment by URL
VERCEL_TOKEN=... vercel redeploy <deployment-url> --prod
```

Or via API:
```bash
GET https://api.vercel.com/v6/deployments?projectId=prj_VhCOwVfdlGkpYW8uQzmS5pANGHoK&limit=10
POST https://api.vercel.com/v12/deployments/{uid}/rollback
```

## 3. Vercel Env Var Management

### The golden rule

**NEVER delete env vars without owner approval.** Vercel's v2 encryption makes it
impossible to distinguish an empty var from a legitimately-populated one via the
API. Every encrypted blob looks the same.

### Listing vars (safe, read-only)

```bash
# Via REST API (always do this first)
GET https://api.vercel.com/v9/projects/outchoke/env
Authorization: Bearer vcp_...

# Response: array of {key, id, type, target, ...}
# NOTE: value field is encrypted/opaque — do NOT use it to判断 if a var is "real"
```

### Adding a var

```bash
POST https://api.vercel.com/v9/projects/outchoke/env
{
  "key": "MOONPAY_API_KEY",
  "value": "pk_live_...",
  "type": "encrypted",
  "target": ["production"]
}
```

### Deleting a var (EXTREME CAUTION)

1. List all vars and record every key + ID
2. Cross-reference against .env.example and DEPLOYMENT_GUIDE checklist
3. Confirm with owner that EACH specific var is safe to remove
4. Delete by ID (not by key — use the `id` field from the list response)

```bash
DELETE https://api.vercel.com/v9/projects/outchoke/env/{env_id}
```

### Current env var checklist

| Var | Status | Notes |
|-----|--------|-------|
| NEXT_PUBLIC_APP_URL | SET | |
| X_CLIENT_ID | SET | |
| X_CLIENT_SECRET | RESTORED 2026-08-29 | Was deleted in incident |
| NEXT_PUBLIC_SUPABASE_URL | SET | |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | SET | |
| SUPABASE_URL | RESTORED 2026-08-29 | Was deleted in incident |
| SUPABASE_ANON_KEY | RESTORED 2026-08-29 | Was deleted in incident |
| SUPABASE_SERVICE_ROLE_KEY | RESTORED 2026-08-29 | Was deleted in incident |
| MOONPAY_API_KEY | SET (mainnet) 2026-09-02 | ROTATE post-setup (provisioned via chat) |
| MOONPAY_API_SECRET | SET (mainnet) 2026-09-02 | ROTATE post-setup (provisioned via chat) |
| MOONPAY_WEBHOOK_TOKEN | SET (mainnet) 2026-09-02 | sharedToken of global webhook `6a97b3820fa6cad56d468831` → `https://www.outchoke.lol/api/webhook/moonpay` |
| MOONPAY_PAYLINKS | SET (mainnet) 2026-09-02 | spice `6a97b36d6fd14cac9597a05d` · fire `6a97b36ecc4dbc7a758af39f` · ice `6a97b36f03eb2dd670beda0b` · moon `6a97b3706ea66db3da62ac16` · king `6a97b371858a584da9e7fa26` · whale `6a97b3727389f32518f16c70` ($1/$3/$10/$25/$100/$500, settle USDC, card on, redirect `/success`) |
| MP_WEBHOOK_DEBUG | SET 2026-09-02 (temporary) | `=1` makes the webhook log the full raw payload (`[webhook] capture`). Debug windows ONLY — payload carries payer wallet/email. Remove when done (removal needs a redeploy to take effect). |
| AUTH_SECRET | UNSET (optional) | Has fallback to SUPABASE_SERVICE_ROLE_KEY digest |
| WORKER_SECRET | UNSET (optional) | |
| MOONPAY_API_BASE | UNSET | Mainnet default `api.hel.io` — devnet era ended 2026-09-02 |

## 4. Troubleshooting

### Login returns 503 "login not configured"

**Cause**: `X_CLIENT_ID` or `X_CLIENT_SECRET` missing from Vercel env.
**Check**: `lib/auth-x.ts` → `xCredentials()` returns null without both.
**Fix**: Add/re-add both vars to Vercel. They are a PAIR — one alone won't work.

### Credit packs return 503 "top-ups not configured"

**Cause**: `MOONPAY_API_KEY` or `MOONPAY_API_SECRET` missing.
**Check**: `lib/moonpay.ts` → `moonpayEnabled` is `Boolean(process.env.MOONPAY_API_KEY && process.env.MOONPAY_API_SECRET)`.
**Fix**: Add both to Vercel. Also need `MOONPAY_PAYLINKS` (JSON) and `MOONPAY_WEBHOOK_TOKEN`.

### Board shows empty / seed data

**Cause**: Supabase env vars missing, or DB was wiped.
**Check**: Verify SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY are all set.
**DB query**: `supabase db query --linked "SELECT count(*) FROM projects;"`

### Build fails with "storage unavailable — serving seed board"

**Cause**: Supabase connection failed during static generation.
**Check**: Env vars. Also check Supabase project status (paused? quota exceeded?).

### Auth callback fails silently

**Cause**: X OAuth state/verifier cookies lost. Common on domain changes or cookie
policy mismatch (secure flag in non-HTTPS). Check `lib/auth-x.ts` → `secureCookieOptions`.

### MoonPay webhook returns 401

**Cause**: `MOONPAY_WEBHOOK_TOKEN` missing or mismatched. The webhook verifies
dual-layer auth (bearer token + HMAC-SHA256 body signature). Both must match.
**Webhook URL**: `https://www.outchoke.lol/api/webhook/moonpay` (www domain is the
webhook host — bound 2026-09-02). Every non-credit exit logs a `[webhook]` reason
line to Vercel runtime logs; check there first.
**Verify end to end**: `node scripts/webhook-e2e.mjs --mode probe` (no secret needed),
then `--mode verify` (signed, no mint), then `--mode replay --yes --sub <x-sub>`.

### No webhook deliveries at all (charge completes, nothing in logs)

**Cause**: hel.io auto-disables a webhook after repeated failed deliveries (e.g. the
env-var incident window returned 500/401 for hours). A disabled webhook stays
disabled after the env is fixed.
**Fix**: hel.io dashboard → Developers → Webhooks → re-enable + Replay the failed
delivery (grants are idempotent on charge id, replay is safe). Then confirm with
`node scripts/webhook-e2e.mjs --mode verify`.

### MoonPay charge fails

**Cause**: Wrong MOONPAY_API_BASE (sandbox vs prod). Paylinks are environment-specific.
Sandbox keys + prod paylinks = fail. Ensure MOONPAY_API_BASE is UNSET for production.
**On devnet**: a reset invalidates paylink ids — charges fail with a helio 4xx at
creation (`[topup]` errors in logs). Re-set the keyset per "The devnet sandbox
is EPHEMERAL".

## 5. Supabase Operations

### Running queries from sandbox

```bash
# Interactive (linked project)
supabase db query --linked "SELECT count(*) FROM receipts;"

# Multi-line: pipe a .sql file
supabase db query --linked < /tmp/my_query.sql
```

### Running queries via Management API (from local env)

```python
import requests
resp = requests.post(
    'https://api.supabase.com/v1/projects/ieculvxotregvwkirbqr/database/query',
    headers={'Authorization': 'Bearer sbp_...'},
    json={'query': 'SELECT count(*) FROM projects;'}
)
```

### Migrations

```bash
# Create a new migration
supabase migration new describe_your_change
# Edit the generated .sql file, then:
supabase db push
```

### Seed data

- `supabase/seed.sql` contains prompt_messages (lore deck) only as of 2026-08-29
- Board/receipt/donor seeding was removed
- `lib/seed.ts` exports an empty `SEED[]` array (SSR fallback only)

### Purge seed data (if ever needed again)

```sql
SELECT purge_seeds();
```

Wipes: seed receipts, seed projects, seed donors, agg_checkpoints.
Does NOT touch prompt_messages or real user data.

## 6. Auth Flow Deep-Dive

```
Client                    Server                     X (Twitter)
  |                         |                            |
  |-- GET /api/auth/login ->|                            |
  |                         |-- check X_CLIENT_ID+SECRET |
  |                         |-- generate PKCE verifier   |
  |                         |-- set cookies (state,verifier)
  |<- 302 redirect --------|                            |
  |                                                     |
  |---------------------- user authenticates --------->|
  |                                                     |
  |<--------------------- redirect with code ---------|
  |                         |                            |
  |-- GET /api/auth/x/callback?code&state ------------->|
  |                         |-- verify state cookie     |
  |                         |-- exchange code for token |
  |                         |-- fetch /2/users/me        |
  |                         |-- mint session cookie     |
  |<- 302 redirect (/) -----|                            |
```

Session cookie: signed HMAC token containing `{sub, handle, name?, avatar?}`.
Verified on every request by `lib/session.ts`.
No server-side session store — cookie is self-contained.

## 7. Payment Flow Deep-Dive

```
Client              Server                 MoonPay (hel.io)
  |                   |                        |
  |-- POST /api/checkout {band} -->|            |
  |                   |-- check API_KEY+SECRET |
  |                   |-- create charge via API --------->|
  |                   |<-- charge {url, id}  -------------|
  |<- 200 {url, co} --|                        |
  |                                            |
  |--- user pays on hel.io hosted page ------->|
  |                                            |
  |        https://www.outchoke.lol            |
  |           (the webhook host)               |
  |                   |<-- POST /api/webhook/moonpay
  |                   |    (bearer + HMAC over raw body)
  |                   |-- verify dual auth      |
  |                   |-- grant_pack_power()     |
  |                   |<-- 200 {credited} ------|
  |                                            |
  |<- redirect to /success?co=<id>             |
  |                   |                        |
  |-- GET /api/power/topup-lookup?co=<id> ---->|
  |                   |-- lookup ledger row     |
  |<- 200 {pack: {power, ...}} ----------------|
```

**The webhook host is `https://www.outchoke.lol`** (bound 2026-09-02). The URL
registered in the hel.io dashboard must be exactly
`https://www.outchoke.lol/api/webhook/moonpay`. A webhook pointed at a removed
domain or an old deployment URL still "works" from helio's view while crediting
nothing — always verify the URL, not just the enabled flag.

### Webhook delivery operations

- **Every non-credit exit logs a `[webhook]` reason line** to Vercel runtime
  logs (rejected/ignored/no-metadata/no-band/stale/grant-failed/credited).
  A missing credit must be explainable from logs alone. `vercel logs www.outchoke.lol | grep webhook`
- **Capture a real payload**: set `MP_WEBHOOK_DEBUG=1` in Vercel (needs a
  redeploy to take effect) → the next delivery logs its full raw body as
  `[webhook] capture …`. Save it to `scripts/fixtures/` and remove the env var.
- **Replay / e2e**: `node scripts/webhook-e2e.mjs` —
  - `--mode probe` (no secret): unsigned POST → 401, endpoint alive
  - `--mode verify`: signed pending event → ignored, proves token+HMAC, mints nothing
  - `--mode replay --yes --sub <x-sub> --band spice`: signed success event → credits
    (idempotent on charge id; rerun same `--charge-id` for the duplicate test)
  - `--mode duplicate --yes …`: same charge id → `duplicate:true`, no double grant
  - `--mode fixture --fixture <file> --yes`: replays a REAL captured payload verbatim
- **Silent delivery stop**: helio auto-disables a webhook after repeated failed
  deliveries (it returned 500/401 for hours during the 2026-08-29 env incident).
  A disabled webhook stays disabled after the env is fixed — re-enable + Replay
  in the dashboard. Proven 2026-09-02: a real purchase completed with zero
  delivery attempts while our endpoint was healthy.

### ⚠️ The devnet sandbox is EPHEMERAL — expect resets

The `api.dev.hel.io` sandbox **resets after some days** (confirmed 2026-09-02:
webhook gone, paylinks/keys possibly invalidated). Nothing built on devnet is
durable. Production (`api.hel.io`) is the real rail — devnet is for testing only.

**After every devnet reset, re-set ALL FIVE together** (they are one keyset):

1. Recreate paylinks in the dev dashboard → export ids as
   `MOONPAY_PAYLINKS` (JSON `{"spice":"…","salt":"…",…}`) in Vercel
2. Recreate the global webhook → URL `https://www.outchoke.lol/api/webhook/moonpay`,
   note the shared token → `MOONPAY_WEBHOOK_TOKEN`
3. If keys were rotated: `MOONPAY_API_KEY` + `MOONPAY_API_SECRET`
4. `MOONPAY_API_BASE=https://api.dev.hel.io` stays
5. Redeploy (env changes need a redeploy), then verify in escalating order:
   ```bash
   node scripts/webhook-e2e.mjs --mode probe    # no secret needed
   MOONPAY_WEBHOOK_TOKEN=<new> node scripts/webhook-e2e.mjs --mode verify
   MOONPAY_WEBHOOK_TOKEN=<new> node scripts/webhook-e2e.mjs --mode replay --yes --sub <x-sub> --band spice
   ```
   A real checkout attempt (GiftBar → pay → credit) is the final gate.

### MoonPay Receipt Links

The "payment" link next to each pack purchase in Credit History redirects to
the MoonPay hosted transaction receipt. The URL is built directly from the
charge ID stored in the ledger:
```
Dev:  https://moonpay.dev.hel.io/transactions/outgoing/{chargeId}
Prod: https://moonpay.hel.io/transactions/outgoing/{chargeId}
```

The domain is auto-derived from `MOONPAY_API_BASE`:
- If `MOONPAY_API_BASE` contains `.dev.` (e.g. `https://api.dev.hel.io`) → `moonpay.dev.hel.io`
- Otherwise (default `https://api.hel.io`) → `moonpay.hel.io`

No additional env vars are needed. The helper lives in `lib/moonpay.ts` as
`moonpayTransactionUrl(chargeId)`. The redirect route is at
`/api/moonpay-link/[rid]` which looks up the charge ID from the ledger row.
Key invariants:
- Credits ONLY come from the webhook — never from client calls
- Webhook verification is dual-layer (bearer token + timing-safe HMAC)
- `additionalJSON` in the charge carries `{kind, sub, band}` — server-stamped, client can't forge
- Idempotent: same charge ID won't double-credit

### Current webhook + pack config (2026-09-02, mainnet)

**Webhook** (created via API; the registration response is the source of truth —
helio's webhook list/retrieve endpoints 500 or return empty intermittently, the
dashboard is the reliable view):

| Field | Value |
|---|---|
| id | `6a97b3820fa6cad56d468831` |
| name | `outchoke credit webhook` |
| scope | **global** — every paylink transaction, no paylinkId binding |
| targetUrl | `https://www.outchoke.lol/api/webhook/moonpay` |
| event | `CREATED` (helio fires this name on transaction events; `transactionStatus` is the truthful settled/pending signal) |
| sharedToken | lives in Vercel `MOONPAY_WEBHOOK_TOKEN` (bearer + HMAC key) |

**Pack paylinks** (six, ids in the env table above): USD-priced $1/$3/$10/$25/$100/$500
in micro-units (helio's `price` field is the currency's smallest unit, 6 decimals —
send `1` and the checkout shows $0.000001), settle **USDC** to the account custody
wallet, card payments on, redirect to `/success`, and **required customer fields:
Full Name + Email + Delivery Address** (`requireFullName/requireEmail/requireDeliveryAddress`).

**PII note**: the required customer fields mean real webhook payloads carry buyer
name/email/address. The `MP_WEBHOOK_DEBUG` capture window therefore logs PII —
redact before committing any captured payload as a fixture, keep the flag off
unless actively debugging.

## 8. Sandbox

| Property | Value |
|----------|-------|
| Host | 172.93.218.221:2222 |
| OS | Alpine Linux v3.24 (gVisor) |
| Project path | /root/workspace/outchoke.lol |
| Key | /home/z/my-project/upload/id_ed25519 |

### Available tools

- git (deploy key for GitHub)
- node 24.18.1 + bun 1.4.0
- supabase CLI (linked, token: sbp_28b4...)
- vercel CLI (logged in as khangtd09, token: vcp_1mNJ...)
- python3 (stdlib only — no pip, no psycopg2)
- pm2

### SSH access (from local env)

```python
import paramiko
key = paramiko.Ed25519Key.from_private_key_file('/home/z/my-project/upload/id_ed25519')
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('172.93.218.221', port=2222, username='root', pkey=key, timeout=15)
stdin, stdout, stderr = client.exec_command('command')
print(stdout.read().decode())
client.close()
```

## 9. Incident Log

### 2026-09-02 — Webhook deliveries silently stopped (real purchase not credited)

**Severity**: P1 (money taken, power never granted)

**Evidence**: a live devnet purchase completed 2026-09-02 with ZERO delivery
attempts — no `[webhook]` log line on either host, no new `kind='pack'` ledger
row (head stayed at seq 7435 from 08-30 08:09). Endpoint itself was healthy
(probe 401s, code paths verified, deploy current).

**Root cause**: the devnet sandbox RESET a few days after setup (owner-confirmed
2026-09-02 — devnet is ephemeral, see "The devnet sandbox is EPHEMERAL" above),
wiping the webhook. The 08-29 env incident's 500/401 storm (and helio's
auto-disable-after-12-retries behavior) remains a contributing mechanism to
watch for in prod.

**Remediation shipped**:
- `[webhook]` reason logging on every non-credit exit (`app/api/webhook/moonpay`)
- `MP_WEBHOOK_DEBUG` full-payload capture gate
- `scripts/webhook-e2e.mjs` replay/e2e harness (probe/verify/replay/duplicate/fixture)
- Migration bookkeeping repaired (0829000008 + 0830000002/3 recorded 2026-09-02
  after being applied via raw SQL during the incident)
- Recovery: dashboard → re-enable webhook + Replay failed deliveries (idempotent)

### 2026-08-29 — Env Var Mass Deletion

**Severity**: P1 (login + payments + data access all broken)

**Root cause**: Automated cleanup attempted to delete 12 "empty shell" Vercel env vars.
Vercel's v2 encryption makes it impossible to distinguish between an empty encrypted
var and a legitimately-populated one via the API — both return opaque encrypted blobs.

**Deleted vars**:
- X_CLIENT_SECRET (login broken — 503)
- SUPABASE_URL (server-side DB calls broken)
- SUPABASE_ANON_KEY (server-side fallback broken)
- SUPABASE_SERVICE_ROLE_KEY (admin operations broken)
- MOONPAY_API_KEY (credit packs broken — 503)
- MOONPAY_API_SECRET (credit packs broken — 503)
- MOONPAY_WEBHOOK_TOKEN (webhook verification broken)
- MOONPAY_PAYLINKS (no paylink mapping)

**Resolution**:
1. Supabase vars restored from sandbox `.env.local` (had copies)
2. X_CLIENT_SECRET restored from user (owner provided value)
3. MoonPay API_KEY + API_SECRET restored 2026-08-29 (owner provided). All MoonPay vars restored via API (new paylinks + webhook created, devnet).

**Prevention (enforced)**:
1. DEPLOYMENT_GUIDE.md created with full var checklist
2. sandbox_context.md updated with CRITICAL RULES
3. NEVER delete Vercel env vars without owner approval
4. Always cross-reference .env.example before any deletion
5. Treat every encrypted var as having a real value

### 2026-08-29 — Seed Data Wipe

**What**: User requested removal of all seeded data. Executed `purge_seeds()` on DB,
wiped 2000 prompt_messages, emptied `lib/seed.ts`, cleaned `supabase/seed.sql`.

**Correction**: User clarified prompt_messages (lore deck) should be kept. Restored
2000 rows (1000 pump + 1000 choke) from git history via Supabase Management API.
Final `seed.sql` contains only the prompt_messages inserts.

## 10. Domain & Aliases

| Domain | Type | Status |
|--------|------|--------|
| www.outchoke.lol | Custom domain | Active (Vercel alias) |
| outchoke.lol | Custom domain | Active (Vercel alias) |
| outchoke.vercel.app | Vercel auto | Active |
| outchoke-khangtd09s-projects.vercel.app | Vercel project | Active |

## 11. External Service Accounts

| Service | Account | Access |
|---------|---------|--------|
| GitHub | @0xtrou | Deploy key on sandbox |
| Vercel | khangtd09 | Account token + CLI |
| Supabase | outchoke-ledger | CLI linked, access token |
| X (Twitter) | (owner's dev account) | OAuth 2.0 credentials |
| MoonPay Commerce | (owner's merchant) | API keys + paylinks |
