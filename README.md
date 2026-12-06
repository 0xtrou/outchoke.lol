# OUTCHOKE.LOL

the leaderboard that ranks the .lol meme wave. claim free power every day, pump what you love, choke what you don't. watch it rank.

TikTok-style vertical feed · TikTok-live gift effects · realtime SSE streaming · email sign-in · free daily POWER · dark/light mode · fully responsive.

## what it does

- **the feed** — full-viewport snap-scroll cards, one per project (outbit.lol, outrank.lol, mapbid.lol, …). double-tap anywhere for hype bursts, all taps stream live to everyone.
- **free power** — sign in with your email (6-digit code, no passwords) and claim 100 POWER once a day. the day resets at 00:00 Asia/Ho_Chi_Minh (UTC+7); unclaimed days don't stack. nothing is for sale.
- **pumping** — spend power on a project; every pump fires TikTok-live-style effects scaled to the pour: diamond rain, rocket shake, gold storm, full-screen whale takeover.
- **the ranks** — live leaderboard, FLIP-animated row moves, "just overtook" banners.
- **live indicators** — SSE stream pushes pumps, taps, overtakes, and viewer count in real time (auto-fallback to polling).
- **submit your .lol** — auto-live on the board (validated root domain, rate-limited, 96-project cap).

## quick start

```bash
npm install
npm test        # vitest unit tests (OTP, daily-claim day boundary, email payload)
```

The app needs a Supabase project holding the ledger, plus secrets for sessions and email:

```env
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="eyJ..."
AUTH_SECRET="long-random-string"
RESEND_API_KEY="re_..."
```

Then apply schema + day-one board:

```bash
cd supabase && supabase db push && supabase db query --linked --file seed.sql
```

See `supabase/AGENTS.md` for the ledger contract and `docs/schema-auth-claims.md` for the sign-in + daily-claim storage contract.

## production setup

See **DEPLOYMENT_GUIDE.md** (Cloudflare Workers via `@opennextjs/cloudflare`). Secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`, `WORKER_SECRET`, `INDEXNOW_KEY`, `RESEND_API_KEY`, optional `EMAIL_FROM` (default `outchoke <no-reply@updates.solo.engineer>`), optional `DIRECT_PG_URL` / `SUPABASE_DB_PASSWORD` / `SUPABASE_REGION`.

## security model

- **sign-in codes** — 6 digits from Web Crypto, stored only as an HMAC keyed by `AUTH_SECRET`, 10-minute expiry, 5 attempts per code, single use, constant-time compare, per-IP and per-email rate limits, identical responses whether or not an account exists.
- **sessions** — HMAC-signed httpOnly cookie, fail-closed verify on every action.
- **daily claim** — once per account per Asia/Ho_Chi_Minh day, enforced by a unique (account, day) key in storage, not by the client.
- **rate limits** (Postgres-backed fixed windows on salted hashes): sign-in, claim, pump, choke, submit 3/hour/IP, and more.
- **input sanitization everywhere** — names/tags stripped to safe sets and length caps, domains normalized to the registrable root, client ids restricted to `[A-Za-z0-9_-]`.
- **RLS everywhere** — every table has row-level security with zero policies and web roles hold no privileges; only server code with the service key reads/writes.
- **headers** — nosniff, DENY framing, referrer policy, permissions policy, and a CSP (prod) with `connect-src 'self'` — the browser never talks to Supabase or the email provider directly.

## realtime architecture

```
/api/pump ──spend_power()──▶ Postgres (receipts ledger + events feed)
                                        │
                         /api/stream (SSE, Node runtime)
                         polls read_events(since=<last id>) ~1s per connection
                                        │
                 browser EventSource ◀───┘  (auto-reconnect w/ cursor → 0 missed events)
                                        │
                         fallback: /api/events?since=… polling every 1.5s
```

Event cursors are monotonic bigserial ids so reconnects never miss or replay. Viewers = heartbeats into a TTL'd presence table.

## the ledger (source of truth)

Every claim, pump and interaction lands in an **append-only receipts table** first — daily-claim grants, pump spends, choke/view/link receipts with hashed IPs. Unique partial indexes make every write idempotent by natural key (spend nonce, (claim day, account), captcha proof, dedupe window).

Totals are served from additive **projections** (`project_stats`, `chart_buckets`) folded off the ledger by pg_cron aggregators every 5 seconds with advisory-lock + checkpoint transactions — real-time reads stay cheap, and the ledger remains the source of truth they fold from. `/api/worker` (Workers cron, daily) is the retention janitor.

`GET /api/ohlcv?project={id|system}&metric=ppc&tf={60|900|3600|86400}` is the standard OHLCV endpoint (`{timestamp,open,high,low,close,volume}`) — built from receipt history (`chart_history`), memoized briefly per instance, fail-open on errors. Live last-bar updates ride the SSE tick channel.

Listings are **root-domain unique**: any domain is allowed, `www.`/subdomains are normalized down to the registrable root, duplicates rejected at submit.

## seo + backlink/affiliate flywheel

- **Indexable project pages** `/p/{id}` — SSR + ISR, JSON-LD, canonical, per-project OG titles. Auto-listed in `/sitemap.xml`.
- **Outbound links transit the server** — `/r/{id}` 302 counts real click-throughs; choke confirmations 302 through the app too ("no transit, no count").
- **Embed badge** (the growth loop): `GET /embed/{id}` serves a cached SVG of a project's live rank + power:
  ```html
  <a href="https://outchoke.lol/p/yourapp.lol"><img src="https://outchoke.lol/embed/yourapp.lol" alt="rank on OUTCHOKE.LOL" width="460" height="192"></a>
  ```
- **Affiliate attribution** — any link with `?ref=yourapp.lol` persists the ref; pumps from referred visitors are credited to the referrer on the ranks board. Referrer is validated against the board at pump time.
- Dynamic OG images show live totals for share previews. `robots.txt` blocks `/api/` only.

## burst-traffic architecture (launch-day posture)

- **CDN shield**: `/api/projects` s-maxage 10s + SWR 30s, embed 60s/10m, sitemap 1h — the edge absorbs the stampede, origin sees a trickle.
- **Single-flight + micro-cache** on projects/candles: concurrent bursts coalesce to one origin read.
- **Fail-open reads**: if Postgres hiccups, routes serve the last-known-good board instead of 500s. Writes stay fail-closed (session + unique-index idempotency untouched).
- **Adaptive SSE polling**: 900ms while events flow, 2500ms idle (~3× fewer reads for idle connections), abortable sleeps, client exponential backoff + polling fallback.
- **Client perf**: per-project chart-tick subscriptions (no whole-feed rerenders per event), rAF-batched particle engine with device-class caps, `content-visibility` on off-screen slides, memoized slides/rows, klinecharts + modals code-split (~230kB chart lib only loads for the active slide).

## stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · Supabase Postgres (raw fetch, no SDKs) · Resend HTTP API for sign-in email — zero other runtime deps.

## deploy checklist

- [ ] Supabase project linked, migrations pushed, seed applied (`supabase/AGENTS.md`)
- [ ] Worker secrets set (DEPLOYMENT_GUIDE.md), incl. `RESEND_API_KEY` for the `updates.solo.engineer` sending domain
- [ ] `NEXT_PUBLIC_APP_URL` set to the production origin
- [ ] Sign in with a real inbox, claim today's power, pump something
- [ ] Before real launch: `SELECT purge_seeds();` strips the synthetic day-one board

## license

[MIT](LICENSE).
