# 🚀 OUTCHOKE.LOL — Deployment Guide

> **⚠️ SUPERSEDED IN PART**: storage moved to Supabase Postgres (`supabase/AGENTS.md` is
> the source of truth for all data architecture). The Upstash Redis sections below no longer
> apply — no Redis exists anymore. Polar sandbox/prod flow + Vercel mechanics remain accurate.
>
Three modes, one codebase. No code changes between them — only env vars.

> **Current prod state**: demo mode — no env vars set on Vercel yet. Follow Mode 1 below to go live.

| mode | storage | payments | use |
|---|---|---|---|
| **demo** | in-memory (per instance) | simulated | local dev, zero-config preview |
| **sandbox** | Upstash Redis (shared) | Polar **sandbox** (fake money) | full-flow testing before launch |
| **prod** | Upstash Redis (shared) | Polar **live** (real money) | launch |

Rules that never change, whichever mode you're in:

- Votes credit **only** from the signed Polar webhook (`POST /api/webhook/polar`) — never from a browser call.
- Chokes credit **only** through `/api/choke` with a one-time proof from `/api/choke/verify`, 30s/IP cooldown.
- Reads fail open (last-known-good board beats a 500). Money stays fail-closed.
- Sandbox and live Polar are **fully separate environments** — tokens, products, webhook secrets are NOT interchangeable. Flip all four `POLAR_*` values together.
- Tokens/secrets live **only in Vercel env vars**, never in the repo.

---

## Mode 0 — Demo (local dev, zero config)

```bash
bun install        # or npm install
bun run dev        # :3000
```

No env vars required. What you get:

- in-memory store seeded with the house board (outchoke.lol @ $69.42 + 16 wave clones)
- fake live activity generator (votes/chokes/views ticking every ~1.5–5s)
- simulated payments: checkout returns `/success?co=demo_…` and the vote self-credits ~2.2s later
- `DEMO` badge next to the logo

All of the seeded board + fake activity flows through one service (`lib/seed.ts`) gated by **`SEED_GENERATOR`**: unset or `"true"` = on, exactly `"false"` = off — empty board, no fake ticks, real data only (SSR/OG/sitemap fallbacks go empty too). The ticker never runs once Redis is configured, regardless of the flag.

Gotchas:

- State resets on restart. Fine — it's a meme.
- On **serverless** (Vercel without Redis), memory is per-Lambda-instance: actions may not show across instances. `/api/stream` + `/api/events` each start their own demo generator so activity still looks alive everywhere. This is expected behavior, not a bug — add Redis to fix it.

---

## Mode 1 — Sandbox (recommended pre-launch)

Two pieces: Upstash (shared storage) + Polar sandbox (fake-money payments).

### 1.1 Upstash Redis (~2 min)

1. [console.upstash.com](https://console.upstash.com) → create a database (free tier is plenty; pick the region your Vercel functions will use).
2. Copy the **REST URL** and **REST TOKEN** (NOT the classic TCP credentials — this app speaks raw REST, no SDK).

```bash
vercel env add UPSTASH_REDIS_REST_URL production preview
vercel env add UPSTASH_REDIS_REST_TOKEN production preview
```

The `DEMO` badge disappears once both vars exist. All instances now share state.

### 1.2 Polar sandbox

[sandbox.polar.sh](https://sandbox.polar.sh) is a complete parallel Polar: own org, products, tokens, webhook secrets. Do everything there first. (Current sandbox org id: `e0058006-b0c8-4b09-8af2-c984ccba90bf`.)

#### Products (must match `lib/tiers.ts` EXACTLY)

Sandbox org → **Products** → create six **one-time** products:

| tier key | product name | price |
|---|---|---|
| `spice` | SPICE | $1 |
| `fire` | FIRE | $3 |
| `ice` | ICE | $10 |
| `moon` | MOON | $25 |
| `king` | KING | $100 |
| `whale` | WHALE | $500 |

Prices are re-derived from this config at webhook time — a mismatched product price means votes credit the wrong amount. Don't freestyle.

#### Access token

Settings → **Developers** → new access token (`polar_at_…`). Same environment as everything else in this step (sandbox).

Required scopes for this app:

- `checkouts:write` + `checkouts:read` — creating checkouts (`POST /v1/checkouts` takes a `product_price_id`)
- `products:read` — fetching ids via `GET /v1/products`
- `webhooks:read` + `webhooks:write` — only if you create the endpoint via API; receiving webhooks needs NO scope (the `whsec_` HMAC does the auth)

#### Webhook

Developers → **Webhooks** → add endpoint:

```
https://<your-deployment-domain>/api/webhook/polar
```

Subscribe to **`checkout.created`** and **`checkout.updated`**. Copy the signing secret (`whsec_…`).

Creating via API instead of UI: `POST /v1/webhooks/endpoints` (needs `webhooks:write`) — the response includes the `whsec_` secret **once**, save it immediately. A `403 insufficient_scope` there means the token was created without webhook scopes.

Both event types matter: `created` fires early (some flows), `updated` carries the `status: "succeeded"` transition that actually credits. The handler ignores non-succeeded states idempotently.

### 1.3 Wire it up

```bash
vercel env add POLAR_API_BASE production preview            # https://sandbox-api.polar.sh/v1
vercel env add POLAR_ACCESS_TOKEN production preview        # polar_at_...
vercel env add POLAR_WEBHOOK_SECRET production preview      # whsec_...
vercel env add POLAR_PRODUCTS production preview            # see below
```

`POLAR_PRODUCTS` maps tier keys to **PRICE ids** (`prices[0].id` from each product object), NOT product ids — `POST /v1/checkouts` takes `product_price_id`:

```json
{"spice":"price_abc","fire":"price_def","ice":"price_ghi","moon":"price_jkl","king":"price_mno","whale":"price_pqr"}
```

Fetch them with the org token: `GET /v1/products`, take `prices[0].id` from each of the 6 products.

And pin the site origin (drives webhook success redirect, canonicals, sitemap, embed badges):

```bash
vercel env add NEXT_PUBLIC_APP_URL production preview       # e.g. https://outchoke-git-main-you.vercel.app while testing
```

Optional — locks manual worker POSTs behind `Authorization: Bearer <secret>` (cron GET stays open; the work is idempotent):

```bash
vercel env add WORKER_SECRET production preview
```

Deploy:

```bash
bunx tsc --noEmit     # typecheck gate — always
vercel --prod --yes
```

### 1.4 Verify sandbox end-to-end

Checklist, in order — don't skip ahead:

- [ ] Board loads, no `DEMO` badge, viewer count moves
- [ ] Submit a real domain (any TLD works; normalized to root) — appears on the board
- [ ] Charts render ($/choke candles); first read may compute on miss — give it a beat
- [ ] Tap PUMP IT → Polar **sandbox** checkout opens (test card `4242 4242 4242 4242`)
- [ ] Pay → success page flips from "counting ur bag…" to "it's on the board"
- [ ] Feed shows the vote event + tier FX (💎 rain at $10, 🐋 takeover at $500)
- [ ] Total incremented by exactly the tier price
- [ ] `vercel logs` → `[webhook]` entries clean, no rejects
- [ ] Replay safety: hit `POST /api/worker` (with secret if set) → totals reconcile, nothing drifts
- [ ] CHOKE flow: captcha → confirm → victim's site opens in new tab → app reloads → second choke within 30s gets rate-limited

If the payment succeeds but nothing lands: 9 times out of 10 it's a **token/product/secret from different environments**, or the webhook endpoint URL doesn't match the deployed origin. Check `vercel logs` for `[webhook] rejected:` lines.

---

## Mode 2 — Production (real money)

Same shape, different environment. Nothing else changes.

### 2.1 Polar live org

Repeat the sandbox setup in your **production** Polar org ([polar.sh](https://polar.sh)):

- [ ] Same 6 products, exact same prices
- [ ] New access token from THIS org
- [ ] New webhook endpoint pointing at the production URL, subscribed to `checkout.created` + `checkout.updated`, new `whsec_`

### 2.2 Flip the four `POLAR_*` vars together

```bash
# DROP the sandbox override entirely:
vercel env rm POLAR_API_BASE production

# Swap in live-org credentials:
vercel env add POLAR_ACCESS_TOKEN production      # prod polar_at_...
vercel env add POLAR_WEBHOOK_SECRET production    # prod whsec_...
vercel env add POLAR_PRODUCTS production          # prod price ids
```

Unset `POLAR_API_BASE` == production API (`https://api.polar.sh/v1`). That asymmetry is deliberate — the footgun is leaving the sandbox base in place with live credentials.

### 2.3 Domain

Attach `outchoke.lol` in Vercel (project settings → domains), then:

```bash
vercel env add NEXT_PUBLIC_APP_URL production    # https://outchoke.lol
```

Until this is set, canonicals/success-redirects fall back to `outchoke.vercel.app`. Set it the moment the domain resolves.

### 2.4 Cron reality check

Vercel Hobby limits crons to daily — `vercel.json` ships with `0 3 * * *`. The receipts-reconciliation sweep also piggybacks `/api/projects` reads (throttled to every 5min per instance), so counters stay honest without a frequent cron.

On **Pro**, restore minute-frequency for tighter reconciliation + fresher candle cache:

```json
"crons": [{ "path": "/api/worker", "schedule": "* * * * *" }]
```

### 2.5 Production smoke test

One real purchase through the whole loop before announcing anything:

- [ ] Live checkout → pay real $1 (SPICE) → success page confirms → total +$1
- [ ] Webhook log clean, no `[webhook] rejected`
- [ ] Refund/retry sanity: Polar retries can't double-credit (checkout-id SADD idempotency — replay returns `{credited:false, duplicate:true}`)
- [ ] `GET /api/ohlcv?project=outchoke.lol&metric=ppc&tf=60` returns candles
- [ ] Embed badge renders off-site: `<img src="https://outchoke.lol/embed/outchoke.lol">`

---

## Reference

### Env var summary

| var | scope | demo | sandbox | prod |
|---|---|---|---|---|
| `UPSTASH_REDIS_REST_URL` | server | ✗ | ✓ | ✓ |
| `UPSTASH_REDIS_REST_TOKEN` | server | ✗ | ✓ | ✓ |
| `NEXT_PUBLIC_APP_URL` | client+server | optional | ✓ deployment origin | ✓ `https://outchoke.lol` |
| `SEED_GENERATOR` | server | default on (`"false"` = off) | optional | leave unset/on — house board is brand content |
| `POLAR_API_BASE` | server | ✗ | `https://sandbox-api.polar.sh/v1` | **unset** |
| `POLAR_ACCESS_TOKEN` | server | ✗ | sandbox `polar_at_…` | live `polar_at_…` |
| `POLAR_WEBHOOK_SECRET` | server | ✗ | sandbox `whsec_…` | live `whsec_…` |
| `POLAR_PRODUCTS` | server | ✗ | sandbox **price ids** | live **price ids** |
| `WORKER_SECRET` | server | optional | optional | recommended |

Everything except `NEXT_PUBLIC_APP_URL` is server-only. The browser never talks to Polar (`connect-src 'self'`).

### How the app decides its mode

- `redisEnabled` = both `UPSTASH_*` set → Redis path; else in-memory demo store.
- `polarEnabled` = `POLAR_ACCESS_TOKEN` set → real checkouts; else simulated payment.
- Webhook always requires `POLAR_WEBHOOK_SECRET` — fails closed with 500 if unset, regardless of mode.
- Site origin: `NEXT_PUBLIC_APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → `localhost:3000`.

### Deploy hygiene

```bash
# recurring gotcha: npm run build while `next dev` runs clobbers shared .next
# → phantom "module not found", dead HMR, stale CSS
pkill -f "next dev"; pkill -f "next-server"; rm -rf .next

# gate, ship, verify
bunx tsc --noEmit && vercel --prod --yes
```

If something renders wrong for no reason after a deploy, do the `.next` wipe FIRST before debugging.

### Quick diagnosis

| symptom | likely cause |
|---|---|
| `DEMO` badge on prod | `UPSTASH_*` env vars missing/misnamed on that environment scope |
| payment succeeded, vote never landed | webhook secret/token/products from different environments; wrong endpoint URL; check `[webhook] rejected:` in logs |
| `403 insufficient_scope` on `POST /v1/webhooks/endpoints` | access token created without `webhooks:read`/`webhooks:write` scopes — create a new token with the full scope set |
| checkout creation 422s | empty-string metadata values — Polar rejects them; omit blank fields entirely |
| success page stuck "counting…" >90s | webhook not configured/failing — page confirms only from the SSE stream, never trusts the URL |
| charts blank on fresh deploy | normal on cold cache — first `/api/ohlcv` read computes on miss; cron/piggyback sweep warms it |
| votes land, totals look wrong | run `POST /api/worker` (Bearer secret if set) — receipts ledger is the source of truth, fold reconciles everything |
| feed blank on prod only | CSP `worker-src 'self' blob:` removed from next.config.ts — put it back |
