# 🫳 OUTCHOKE.LOL

the leaderboard that ranks the .lol meme wave. vote with usd. watch it rank. money talks, .lol walks.

TikTok-style vertical feed · TikTok-live gift effects · realtime SSE streaming · Polar payments · dark/light mode · fully responsive.

## what it does

- **the feed** — full-viewport snap-scroll cards, one per project (outbit.lol, outrank.lol, mapbid.lol, …). double-tap anywhere for ⚡❤️ hype, all taps stream live to everyone.
- **voting = money** — pick a tier (🌶️ $1 → 🐋 $500), pay via Polar. votes credit **only** from Polar's signed webhook, never from the browser.
- **fomo effects** — every paid vote fires TikTok-live-style emoji effects scaled to the tier: 💎 rain, 🚀 shake, 👑 gold storm, 🐋 full-screen whale takeover.
- **the ranks** — live leaderboard, total-USD ordering, FLIP-animated row moves, "📈 just overtook" banners.
- **live indicators** — SSE stream pushes votes, taps, overtakes, and viewer count in real time (auto-fallback to polling).
- **submit ur .lol** — auto-live on the board (validated `*.lol` domain, rate-limited, 96-project cap).
- **the house** — outchoke.lol seeds itself at $69.42. dethrone it.

## quick start (zero config)

```bash
npm install
npm run dev
```

No env vars? **DEMO MODE**: in-memory storage, fake live activity, simulated payments. Everything works, nothing is real.

## production setup

### 1. Upstash Redis (storage + pub/sub feed)

Create a free DB at [upstash.com](https://upstash.com), copy the REST URL + token:

```env
UPSTASH_REDIS_REST_URL="https://xxx.upstash.io"
UPSTASH_REDIS_REST_TOKEN="AXX..."
```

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

- **votes credit only from the webhook** — `POST /api/webhook/polar` verifies Standard Webhooks signatures (HMAC-SHA256, dual-key `whsec_` handling, timing-safe compare, ±5 min replay window). The client can never mark a vote paid.
- **idempotent crediting** — every checkout id is SADD-ed into a processed set before crediting; Polar retries can't double-count (tested: replay → `duplicate:true`, no double credit).
- **prices live server-side** — checkout sends only `{projectId, tier}`; amounts come from your Polar products + `lib/tiers.ts`. Voted cents are re-derived from the tier config on webhook receipt, not trusted from payload metadata alone.
- **rate limits** (Redis-backed fixed windows): checkout 10/min/IP, clicks 90/min/IP, submit 3/hour/IP. Click events throttle to ~1/s/project.
- **input sanitization everywhere** — names/tags stripped to safe sets and length caps, domains must match `^[a-z0-9][a-z0-9-]{0,30}\.lol$`, emoji validated as pictographics, client ids restricted to `[A-Za-z0-9_-]`.
- **headers** — nosniff, DENY framing, referrer policy, permissions policy, and a CSP (prod) with `connect-src 'self'` — the browser never talks to Polar directly.
- **secrets** — Redis + Polar credentials are server-only env vars; nothing sensitive ships to the client.

## realtime architecture

```
Polar webhook ──credit──▶ Upstash Redis (totals + LPUSH event feed)
                                │
                 /api/stream (SSE, Node runtime) polls feed ~1s per connection
                                │
        browser EventSource ◀───┘  (auto-reconnect w/ cursor → 0 missed events)
                                │
                 fallback: /api/events?since=… polling every 1.5s
```

Event timestamps are monotonic (`ms * 1024 + counter`) so cursors never miss same-millisecond events. Viewers = ZSET of heartbeats with 45s TTL.

## receipts + worker (source of truth)

Every dollar and every interaction lands in an **append-only raw receipt ledger** first (`rcpt:votes`, `rcpt:interactions`, IP stamped) — polar checkout receipts from the webhook path, choke/view/link/pump receipts with the caller's IP. The `/api/worker` (Vercel cron, every minute — `vercel.json`) then:

1. **folds all receipts** and reconciles the public totals — final $ = seed baseline + exactly what was paid, so the counter can never drift from reality;
2. **pre-builds the OHLCV cache** — every dirty symbol × timeframe (`$/choke` per project + the system index) is rebuilt into a 90s Redis cache, so chart reads are pure cache hits.

`GET /api/ohlcv?project={id|system}&metric=ppc&tf={60|900|3600|86400}` is the standard OHLCV endpoint (`{timestamp,open,high,low,close,volume}`) — feeds klinecharts' data loader directly, serves cache-first, computes + backfills on miss. Live last-bar updates ride the SSE tick channel.

Listings are **root-domain unique**: any domain is allowed (`.lol` no longer required), `www.`/subdomains are normalized down to the registrable root (`www.app.foo.co.uk` → `foo.co.uk`), and duplicates are rejected at submit.

## seo + backlink/affiliate flywheel

- **Indexable project pages** `/project/{id}` — SSR + ISR (60s), JSON-LD ItemList, canonical, per-project OG titles ("OUTBIT — #2 on OUTCHOKE.LOL"). Auto-listed in `/sitemap.xml`.
- **Dofollow backlinks** — every board link passes real PageRank (`rel="noopener"` only) + referrer, on the home feed, ranks, and project pages.
- **Embed badge** (the growth loop): `GET /embed/{id}` serves a cached SVG of a project's live rank + USD. Founders embed it on their site and get a backlink; outchoke.lol gets their traffic:
  ```html
  <a href="https://outchoke.lol/project/yourapp.lol"><img src="https://outchoke.lol/embed/yourapp.lol" alt="rank on OUTCHOKE.LOL" width="280" height="84"></a>
  ```
- **Affiliate attribution** — any link with `?ref=yourapp.lol` persists the ref; votes from referred visitors credit `🤝 $X referred` on the ranks board and project page. Referrer is validated against the board at checkout AND credit time.
- Dynamic OG image (`/opengraph-image`, edge, 5-min cache) shows live totals for share previews. `robots.txt` blocks `/api/` only.

## burst-traffic architecture (launch-day posture)

- **CDN shield**: `/api/projects` s-maxage 10s + SWR 30s, `/api/candles` 30s/60s, embed 60s/10m, sitemap 1h, project pages ISR — the edge absorbs the stampede, origin sees a trickle.
- **Single-flight + micro-cache** on projects/candles: concurrent bursts coalesce to one origin read (20 parallel requests → 1 Redis pipeline).
- **Fail-open reads**: if Redis dies, routes serve the last-known-good board instead of 500s. Payments stay fail-closed (webhook signature + idempotency untouched).
- **Adaptive SSE polling**: 900ms while events flow, 2500ms idle (~3× fewer Redis reads for idle connections), abortable sleeps, client exponential backoff + polling fallback.
- **Client perf**: per-project chart-tick subscriptions (no whole-feed rerenders per event), rAF-batched particle engine with device-class caps, `content-visibility` on off-screen slides, memoized slides/rows, klinecharts + modals code-split (~230kB chart lib only loads for the active slide).

## stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · Upstash Redis REST · Polar — zero other runtime deps.

## deploy checklist

- [ ] Upstash env vars set (app runs shared-state, no more DEMO badge)
- [ ] `NEXT_PUBLIC_APP_URL` set to the production origin
- [ ] **Sandbox pass**: `POLAR_API_BASE=https://sandbox-api.polar.sh/v1` + sandbox token/secret/products — test purchase lands, effects fire, success page confirms, webhook logs clean
- [ ] Production flip: drop `POLAR_API_BASE`, swap in prod token/secret/products
- [ ] Webhook endpoint re-created in the prod org, `checkout.*` events subscribed
- [ ] Test purchase in production
- [ ] Domain `outchoke.lol` attached in Vercel
