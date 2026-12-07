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
npm run db:migrate:local   # create the local D1 (.wrangler/state) from migrations/
npm test                   # vitest: OTP, daily-claim boundary, email payload, D1 integration (real SQL)
bun run dev                # http://localhost:3000, local D1 bound via wrangler.jsonc
npm run preview            # production build on workerd, http://localhost:8787
```

Storage is Cloudflare D1 (SQLite). Schema: `migrations/`; data functions: `lib/store.ts`, `lib/db/auth.ts` (sign-in + daily-claim contract in `docs/schema-auth-claims.md`). Local secrets go in `.dev.vars` (gitignored), e.g. `AUTH_SECRET=...`, `RESEND_API_KEY=...`.

## production setup

Infrastructure as code: `deploy/production.json` declares the D1 database, the worker, its Workers routes on `opensource.solo.engineer/outchoke` (Next `basePath: "/outchoke"`), vars and secret names; `npm run deploy` (`scripts/deploy.ts`) creates missing resources, applies D1 migrations, builds, deploys and sets missing secrets. See **DEPLOYMENT_GUIDE.md**.

## security model

- **sign-in codes** — 6 digits from Web Crypto, stored only as an HMAC keyed by `AUTH_SECRET`, 10-minute expiry, 5 attempts per code, single use, constant-time compare, per-IP and per-email rate limits, identical responses whether or not an account exists.
- **sessions** — HMAC-signed httpOnly cookie, fail-closed verify on every action.
- **daily claim** — once per account per Asia/Ho_Chi_Minh day, enforced by a unique (account, day) key in storage, not by the client.
- **rate limits** (D1-backed fixed windows on salted hashes, one atomic upsert per hit): sign-in, claim, pump, choke, submit 3/hour/IP, and more.
- **input sanitization everywhere** — names/tags stripped to safe sets and length caps, domains normalized to the registrable root, client ids restricted to `[A-Za-z0-9_-]`.
- **no database surface** — D1 is reachable only through the worker's binding; there is no public database endpoint or key.
- **headers** — nosniff, DENY framing, referrer policy, permissions policy, and a CSP (prod) with `connect-src 'self'` — the browser never talks to the database or the email provider directly.

## realtime architecture

```
/api/pump ──store.spendPower()──▶ D1 (receipts ledger; triggers write projections + events row)
                                        │
                         /api/stream (SSE, one per tab)
                         polls events WHERE id > <last id> every 1.5s, ~55s per connection
                                        │
                 browser EventSource ◀───┘  (reconnects with its cursor → 0 missed events)
                                        │
                         fallback: /api/events?since=… polling
```

Event cursors are monotonic AUTOINCREMENT ids so reconnects never miss or replay. Viewers = heartbeats into a TTL'd presence table.

## the ledger (source of truth)

Every claim, pump and interaction lands in an **append-only receipts table** first — daily-claim grants, pump spends, choke/view/link receipts with hashed IPs. Unique indexes make every write idempotent by natural key (spend nonce, (account, claim day), captcha proof, dedupe window).

Totals are served from additive **projections** (`project_stats`, `chart_buckets`) folded off the ledger by AFTER INSERT triggers in the same statement as each receipt — reads stay cheap, and the ledger remains the source of truth they fold from. `/api/worker` (Workers cron, daily) is the retention janitor.

`GET /api/ohlcv?project={id|system}&metric=ppc&tf={60|900|3600|86400}` is the standard OHLCV endpoint (`{timestamp,open,high,low,close,volume}`) — built from the `chart_buckets` projection, memoized briefly per instance, fail-open on errors. Live last-bar updates ride the SSE tick channel.

Listings are **root-domain unique**: any domain is allowed, `www.`/subdomains are normalized down to the registrable root, duplicates rejected at submit.

## seo + backlink/affiliate flywheel

- **Indexable project pages** `/p/{id}` — server-rendered per request, JSON-LD, canonical, per-project OG titles. Auto-listed in `/sitemap.xml`.
- **Outbound links transit the server** — `/r/{id}` 302 counts real click-throughs; choke confirmations 302 through the app too ("no transit, no count").
- **Embed badge** (the growth loop): `GET /embed/{id}` serves a cached SVG of a project's live rank + power:
  ```html
  <a href="https://opensource.solo.engineer/outchoke/p/yourapp.lol"><img src="https://opensource.solo.engineer/outchoke/embed/yourapp.lol" alt="rank on OUTCHOKE.LOL" width="460" height="192"></a>
  ```
- **Affiliate attribution** — any link with `?ref=yourapp.lol` persists the ref; pumps from referred visitors are credited to the referrer on the ranks board. Referrer is validated against the board at pump time.
- Dynamic OG images show live totals for share previews. `robots.txt` blocks `/api/` only.

## burst-traffic architecture (launch-day posture)

- **CDN shield**: `/api/projects` s-maxage 10s + SWR 30s, embed 60s/10m, sitemap 1h — the edge absorbs the stampede, origin sees a trickle.
- **Single-flight + micro-cache** on projects/candles: concurrent bursts coalesce to one origin read.
- **Fail-open reads**: if D1 hiccups, routes serve the last-known-good board instead of 500s. Writes stay fail-closed (session + unique-index idempotency untouched).
- **SSE cursor polling**: 1.5s per connection with a shared per-isolate micro-cache, abortable sleeps, client exponential backoff + polling fallback.
- **Client perf**: per-project chart-tick subscriptions (no whole-feed rerenders per event), rAF-batched particle engine with device-class caps, `content-visibility` on off-screen slides, memoized slides/rows, klinecharts + modals code-split (~230kB chart lib only loads for the active slide).

## stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · Cloudflare Workers + D1 (via @opennextjs/cloudflare) · Resend HTTP API for sign-in email — zero other runtime deps.

## deploy checklist

- [ ] `npm run deploy` with `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `SOLO_ENGINEER_RESEND_API_KEY` exported (DEPLOYMENT_GUIDE.md)
- [ ] `.deploy/secrets.json` copied to the password manager
- [ ] Sign in with a real inbox, claim today's power, pump something

## license

[MIT](LICENSE).
