# OUTCHOKE.LOL

the leaderboard that ranks the .lol meme wave. pump with usd. watch it rank. money talks, .lol walks.

TikTok-style vertical feed · TikTok-live gift effects · realtime SSE streaming · Polar payments · dark/light mode · fully responsive.

## what it does

- **the feed** — full-viewport snap-scroll cards, one per project (outbit.lol, outrank.lol, mapbid.lol, …). double-tap anywhere for hype bursts, all taps stream live to everyone.
- **pumping = money** — pick a tier (spice $1 → whale $500), pay via Polar. pumps credit **only** from Polar's signed webhook, never from the browser.
- **fomo effects** — every paid pump fires TikTok-live-style icon effects scaled to the tier: diamond rain, rocket shake, gold storm, full-screen whale takeover.
- **the ranks** — live leaderboard, total-USD ordering, FLIP-animated row moves, "just overtook" banners.
- **live indicators** — SSE stream pushes pumps, taps, overtakes, and viewer count in real time (auto-fallback to polling).
- **submit ur .lol** — auto-live on the board (validated root domain, rate-limited, 96-project cap).
- **the house** — outchoke.lol seeds itself at $69.42. dethrone it.

## quick start

```bash
npm install
```

The app needs one thing to be real: a Supabase project holding the ledger.

```env
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="eyJ..."
```

Then apply schema + day-one board:

```bash
cd supabase && supabase db push && supabase db query --linked --file seed.sql
```

See `supabase/AGENTS.md` for the full data contract.

## production setup

### 1. Supabase (all storage)

Create a project ([supabase.com](https://supabase.com)) → `supabase link --project-ref <ref>` → `supabase db push`. The migrations provision everything: append-only receipts ledger (source of truth), projects registry, events feed, choke captcha state, per-job aggregator checkpoints. Copy URL + service_role key into env.

### 2. Polar (payments) — sandbox first, then production

Polar ships a fully separate sandbox at [sandbox.polar.sh](https://sandbox.polar.sh) (own org, products, tokens, webhook secrets). Test the whole flow there, then repeat in production and flip the four `POLAR_*` env values together.

1. In the sandbox org → **Products**. Create 6 **one-time** products with these exact prices (must match `lib/tiers.ts`):

   | key | product | price |
   |-----|---------|-------|
   | `spice` | SPICE | $1 |
   | `fire` | FIRE | $3 |
   | `ice` | ICE | $10 |
   | `moon` | MOON | $25 |
   | `king` | KING | $100 |
   | `whale` | WHALE | $500 |

2. Settings → **Developers** → access token (`polar_at_...`).
3. **Webhooks** → add endpoint `https://your-deployment.vercel.app/api/webhook/polar`, subscribe to `checkout.created` + `checkout.updated`. Copy the signing secret (`whsec_...`).

```env
POLAR_API_BASE="https://sandbox-api.polar.sh/v1"   # sandbox; leave unset for production
POLAR_ACCESS_TOKEN="polar_at_..."                  # from the SAME environment
POLAR_WEBHOOK_SECRET="whsec_..."
POLAR_PRODUCTS='{"spice":"prod_...","fire":"prod_...","ice":"prod_...","moon":"prod_...","king":"prod_...","whale":"prod_..."}'
```

See `.env.example` for the full annotated list.

### 3. Vercel

```bash
npm i -g vercel
vercel          # link project
vercel env add ...   # add every var from .env.example (production: no POLAR_API_BASE)
vercel --prod
```

Set `NEXT_PUBLIC_APP_URL` on Vercel (e.g. `https://outchoke.lol`) — it drives canonicals, sitemap, robots, embed badges and the Polar success redirect. If unset, the app falls back to Vercel's automatic production URL, then `localhost` in dev.

## security model

- **pumps credit only from the webhook** — `POST /api/webhook/polar` verifies Standard Webhooks signatures (HMAC-SHA256, dual-key `whsec_` handling, timing-safe compare, ±5 min replay window). The client can never mark a pump paid.
- **idempotent crediting** — the receipts table carries a unique index on the Polar checkout id; Polar retries cannot double-count (`credit_vote` returns `{duplicate:true}` on replay).
- **prices live server-side** — checkout sends only `{projectId, tier}`; amounts come from your Polar products + `lib/tiers.ts`. Pumped cents are re-derived from the tier config on webhook receipt, not trusted from payload metadata alone.
- **rate limits** (Postgres-backed fixed windows): checkout 10/min/IP, clicks 90/min/IP, submit 3/hour/IP.
- **input sanitization everywhere** — names/tags stripped to safe sets and length caps, domains normalized to the registrable root, emoji validated as pictographics, client ids restricted to `[A-Za-z0-9_-]`.
- **RLS everywhere** — every table has row-level security with zero policies: anon/authenticated clients see nothing; only server code with the service key reads/writes.
- **headers** — nosniff, DENY framing, referrer policy, permissions policy, and a CSP (prod) with `connect-src 'self'` — the browser never talks to Polar directly.
- **secrets** — Supabase + Polar credentials are server-only env vars; nothing sensitive ships to the client.

## realtime architecture

```
Polar webhook ──credit_vote()──▶ Postgres (receipts ledger + events feed)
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

Every dollar and every interaction lands in an **append-only receipts table** first — polar checkout receipts from the webhook path, choke/view/link/pump receipts with hashed IPs. Unique partial indexes make every write idempotent by natural key (checkout id, captcha proof, dedupe window).

Totals are served from additive **projections** (`project_stats`, `chart_buckets`) folded off the ledger by pg_cron aggregators every 5 seconds with advisory-lock + checkpoint transactions — real-time reads stay cheap, and the ledger remains the source of truth they fold from. `/api/worker` (Vercel cron, daily) is the retention janitor.

`GET /api/ohlcv?project={id|system}&metric=ppc&tf={60|900|3600|86400}` is the standard OHLCV endpoint (`{timestamp,open,high,low,close,volume}`) — built from receipt history (`chart_history`), memoized briefly per instance, fail-open on errors. Live last-bar updates ride the SSE tick channel.

Listings are **root-domain unique**: any domain is allowed, `www.`/subdomains are normalized down to the registrable root, duplicates rejected at submit.

## seo + backlink/affiliate flywheel

- **Indexable project pages** `/p/{id}` — SSR + ISR, JSON-LD, canonical, per-project OG titles. Auto-listed in `/sitemap.xml`.
- **Outbound links transit the server** — `/r/{id}` 302 counts real click-throughs; choke confirmations 302 through the app too ("no transit, no count").
- **Embed badge** (the growth loop): `GET /embed/{id}` serves a cached SVG of a project's live rank + USD:
  ```html
  <a href="https://outchoke.lol/p/yourapp.lol"><img src="https://outchoke.lol/embed/yourapp.lol" alt="rank on OUTCHOKE.LOL" width="460" height="192"></a>
  ```
- **Affiliate attribution** — any link with `?ref=yourapp.lol` persists the ref; pumps from referred visitors credit `$X referred` on the ranks board. Referrer is validated against the board at checkout and credit time.
- Dynamic OG images show live totals for share previews. `robots.txt` blocks `/api/` only.

## burst-traffic architecture (launch-day posture)

- **CDN shield**: `/api/projects` s-maxage 10s + SWR 30s, embed 60s/10m, sitemap 1h — the edge absorbs the stampede, origin sees a trickle.
- **Single-flight + micro-cache** on projects/candles: concurrent bursts coalesce to one origin read.
- **Fail-open reads**: if Postgres hiccups, routes serve the last-known-good board instead of 500s. Payments stay fail-closed (webhook signature + unique-index idempotency untouched).
- **Adaptive SSE polling**: 900ms while events flow, 2500ms idle (~3× fewer reads for idle connections), abortable sleeps, client exponential backoff + polling fallback.
- **Client perf**: per-project chart-tick subscriptions (no whole-feed rerenders per event), rAF-batched particle engine with device-class caps, `content-visibility` on off-screen slides, memoized slides/rows, klinecharts + modals code-split (~230kB chart lib only loads for the active slide).

## stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · Supabase Postgres (raw fetch, no SDKs) · Polar — zero other runtime deps.

## deploy checklist

- [ ] Supabase project linked, migrations pushed, seed applied (`supabase/AGENTS.md`)
- [ ] `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` set on Vercel
- [ ] `NEXT_PUBLIC_APP_URL` set to the production origin
- [ ] **Sandbox pass**: `POLAR_API_BASE=https://sandbox-api.polar.sh/v1` + sandbox token/secret/products — test purchase lands, effects fire, success page confirms, webhook logs clean
- [ ] Production flip: drop `POLAR_API_BASE`, swap in prod token/secret/products
- [ ] Webhook endpoint re-created in the prod org, `checkout.*` events subscribed
- [ ] Before real launch: `SELECT purge_seeds();` strips the synthetic day-one board
- [ ] Test purchase in production
- [ ] Domain `outchoke.lol` attached in Vercel
