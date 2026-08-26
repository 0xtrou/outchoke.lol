# AGENTS.md — OUTCHOKE.LOL

Meta-leaderboard for the meme-SaaS wave: projects get listed (any root domain), users **PUMP** them with real USD (Polar) and **CHOKE** them down (captcha-gated counter-action). TikTok vertical feed, TikTok-live effects, live SSE everything, klinecharts $/choke candles. Degen lowercase copy everywhere — match the tone.

- **Storage**: Supabase Postgres ONLY (`supabase/` — see supabase/AGENTS.md). No Redis, no demo mode. Day-one board = seed.sql rows; `purge_seeds()` before launch.
- **Prod**: https://outchoke.vercel.app — canonical alias, auto-served by the **`outchoke`** project's production deployments (owner `khangtd09s-projects`). ⚠️ Deploy target is the project named **`outchoke`** — it holds ALL env vars (Supabase/Polar). A second, env-less Vercel project `outdoor.lol` (`prj_XBpQTNRlqGLD8Nq38jVCAmnFrV6t`) was accidentally created 2026-08-26 by a bad `vercel link --project outdoor.lol`; deploying there = board renders empty + `/product/*/details` 404s (no Supabase). If `vercel ls` shows a different project than `outchoke`, relink first: `vercel link --yes --project outchoke`. Deleting the orphan needs its owner's call.
- **Deploy**: deploying to the `outchoke` project auto-aliases `outchoke.vercel.app` to the fresh build — no manual alias dance needed. If you ever see drift anyway: copy the newest 'Production / Ready' URL from `vercel ls`, then `vercel alias set <url> outchoke.vercel.app`.
  `outchoke-khangtd09s-projects.vercel.app` was removed as redundant; `outdoorlol-git-main-*` stays (branch previews). `outchoke.lol` custom domain is NOT bound yet.
- **Repo**: `git@github.com:0xtrou/outchoke.lol.git` (private), branch `main`
- **Local dir**: `~/Workspace/Cabin/outdoor.lol` (folder kept the old name — filesystem only, don't rename casually)

## Commands

```bash
bun run dev            # dev on :3000 (user's preference — NOT npm run dev)
npm run build          # production build (turbopack)
bunx tsc --noEmit      # typecheck gate — always run before commit
vercel --prod --yes    # deploy (CLI logged in as khangtd09)
```

### Build/dev gotcha (recurring)
`npm run build` while dev is running **clobbers the shared `.next`** → phantom "module not found" errors, dead HMR, silently stale CSS/JS. Fix pattern:
```bash
pkill -f "next dev"; pkill -f "next-server"; rm -rf .next
# then either build or (nohup bun run dev >/tmp/outdoor-dev.log 2>&1 &)
```
If something renders wrong for no reason, do this FIRST before debugging.

## Stack

Next.js 15 App Router + Turbopack · TypeScript strict · Tailwind v4 (CSS-first tokens in `app/globals.css`, oklch) · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · klinecharts v10 · Upstash Redis REST (raw fetch pipeline, no SDK) · Polar (raw fetch, no SDK). Zero other runtime deps.

## Architecture principles (the WHY behind the map)

1. **Dual-backend store, one interface.** Every `lib/store.ts` method has a Redis path (prod) and a `globalThis` in-memory path (zero-config demo/dev; the demo generator lives in the mem path only). Consequence: demo mode on Vercel = per-Lambda-instance state — actions may not show across instances. Any new state must implement BOTH paths or it silently breaks one mode.

2. **Receipts are the source of truth; counters are a cache.** Writes = fast-path increment (instant UX) + append raw receipt (`rcpt:votes` / `rcpt:interactions`, IP-stamped). The worker folds ALL receipts and overwrites totals = seed baseline + receipts — the $ counter can never drift from what was actually paid; Polar retries/replays self-reconcile. Live path and worker converge on the same numbers by construction.

3. **Write-through chart pipeline.** Vote/choke → `markCandlesDirty(project, "system")` → worker prebuilds every dirty symbol × timeframe into a 90s Redis cache → `/api/ohlcv` serves cache-first, compute-on-miss, fail-open stale. Chart reads never stampede origin during a burst; a miss can't 500 a chart. `buildRatioCandles` walks votes/chokes event-by-event (cumulative $/choke, two-direction candles, volume forward-filled).

4. **Client main thread = FX + setState only.** SSE event → App fires gift/sound FX → pushes to the board Web Worker → worker batches 200ms, folds totals/rank/engagements/ticker/stats, one commit back (zero longtasks measured under live load; the rAF-tween scroll pager stays responsive). `useBoardEngine` has a main-thread fallback watchdog — a blocked worker (CSP) must never blank the feed.

5. **Money and state never trust the client; reads always fail open.** Exactly two credit paths, both fail-closed: Polar webhook (HMAC + replay window + SADD idempotency + server-derived amounts) and choke (server captcha → one-time proof → SET-NX 30s/IP). Everything else (`/api/projects`, `/api/ohlcv`, logos) is fail-open: CDN micro-cache + single-flight + stale-on-error + seed fallback — a leaderboard serving 10s-old numbers beats one that 500s mid-stampede.

Cross-cutting: **realtime fan-out = shared Redis list** (`feed`, capped 300) — SSE polls 900ms hot / 2.5s idle per connection; events carry monotonic `ts` (ms·1024+counter) cursors; client dedupes by event id so SSE/poll overlap can't double-apply. **Domains normalize to registrable root at every boundary** (submit/crawl/logo/ref/choke URL) — uniqueness enforced by key shape, not scattered checks.

## Architecture map

| Area | Files |
|---|---|
| Store (dual-backend: Redis or in-memory demo) | `lib/store.ts` — `globalThis.__outdoorMem` singleton; demo generator (crash-proof tick) |
| Raw receipts ledger (source of truth, IP-stamped) | `lib/receipts.ts` |
| Worker: folds receipts → totals reconcile + prebuilds candle cache | `app/api/worker/route.ts`, `vercel.json` cron (daily 3am — Hobby limit; sweep also piggybacks `app/api/projects/route.ts` every 5min) |
| OHLCV standard endpoint (klinecharts-native) | `app/api/ohlcv/route.ts`, cache/dirty in `lib/candlestore.ts`, builders in `lib/candles.ts` (volume forward-filled) |
| Choke flow: captcha → verify → confirm → visit site → reload, 30s/IP cooldown | `app/api/choke/route.ts`, `app/api/choke/verify/route.ts`, `components/ChokeModal.tsx` |
| Board engine (Web Worker — all fold/rank/ticker/stats compute off-thread) | `workers/board.worker.ts`, `hooks/useBoardEngine.ts` (main-thread fallback watchdog — a blocked worker must never blank the app) |
| Realtime | `app/api/stream/route.ts` (SSE) + `app/api/events` fallback, `hooks/useLive.ts`, events in `lib/events.ts` (ts = ms*1024+counter) |
| Payments | `lib/polar.ts` (checkout + Standard-Webhooks HMAC verify), `app/api/checkout`, `app/api/webhook/polar` |
| Domains | `lib/validate.ts` — ANY TLD allowed, normalized to ROOT domain (`www.` stripped, multi-suffix list for co.uk etc.), unique per root at submit |
| Site URL | `lib/site.ts` — `NEXT_PUBLIC_APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → localhost. No hardcoded prod domain. |
| Logos | `app/api/logo/[id]` — s2 → DuckDuckGo ip3 → favicon.ico → brand-tile SVG (never 404s). Tile glass uses `lib`-side %-padding ON THE CHILD (parent-relative %-padding blew up small tiles — see gotchas). |

UI: `components/App.tsx` (root client; SEO head sync effect, FX dispatch only), `Feed.tsx` (snap scroll + custom rAF-tween pager, mobile liquid-glass swipe hint), `ProjectSlide.tsx` (chart 19vh, yHeadroom 3), `Candles.tsx` (one chart component everywhere; fullscreen = native API + body-portaled overlay for iOS), `Leaderboard.tsx` (ranks page; IndexPanel stat strip + search pill), `TopBar.tsx` (mobile = logo + viewers + hamburger only; everything else lives in the left `Nav.tsx` drawer), `ActivityTicker.tsx` (bottom-left, bottom-to-top, 3 mobile/4 desktop), `Ticker.tsx` (top marquee, transform-only wave/money animations).

## Security model — DO NOT TOUCH (fail-closed by design)

- Votes credit **only** from `POST /api/webhook/polar`: Standard-Webhooks HMAC-SHA256 (dual `whsec_` key forms, timing-safe), ±5min replay window, SADD idempotency on checkout id, amounts re-derived from server tier config.
- Chokes credit **only** through `/api/choke` with a one-time proof from `/api/choke/verify`; per-IP 30s cooldown (Redis SET NX).
- CSP (prod only): `worker-src 'self' blob:` is REQUIRED (Next bundles workers as blob:) — removing it blanks the feed. `connect-src 'self'` — browser never talks to Polar.
- Rate limits in `lib/ratelimit.ts` (Redis fixed-window, memory fallback).

## Env / deploy state

`.env.example` is accurate and annotated. Current prod state: **demo mode** — no env vars set on Vercel yet. Demo mode on serverless = **per-Lambda-instance in-memory state** → user actions/credits may not show across instances. The fix (not a code change) is:

1. Upstash Redis (free) → `vercel env add UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` → shared state, everything live.
2. **Polar sandbox** (sandbox.polar.sh — fully separate env from polar.sh; tokens/products/secrets NOT interchangeable):
   - Org: `e0058006-b0c8-4b09-8af2-c984ccba90bf` (sandbox)
   - Products: all 6 exist, one-time, exact tier prices — SPICE $1 / FIRE $3 / ICE $10 / MOON $25 / KING $100 / WHALE $500. IDs fetched via `GET /v1/products` with the org token; wired through `POLAR_PRODUCTS` env (`{"spice":"<id>",...}`).
   - **POLAR_PRODUCTS maps tier → PRICE id** (`prices[0].id` from the product object), NOT product id — `POST /v1/checkouts` takes `product_price_id`. Polar 422s empty-string metadata values (omit blanks). Checkout creation needs `checkouts:write`.
   - Access token scopes — this app needs: `checkouts:write` `checkouts:read` `products:read` `webhooks:read` `webhooks:write` (webhook scopes only for endpoint creation via API; receiving webhooks needs NO scope — `whsec_` HMAC does the auth). Full Polar scope list if going wide: benefits, checkout_links, checkouts, custom_fields, customer_meters, customer_portal, customer_seats, customer_sessions, customers, discounts, events, files, license_keys, members, meters, metrics, orders, organizations, products, refunds, subscriptions, webhooks — each `:read`/`:write`.
   - Webhook endpoint: `https://outchoke.vercel.app/api/webhook/polar`, events `checkout.created` + `checkout.updated`. Creating via API: `POST /v1/webhooks/endpoints` (needs `webhooks:write`) — response includes the `whsec_` secret once.
   - Env vars → `POLAR_API_BASE=https://sandbox-api.polar.sh/v1`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCTS`. Prod later: drop `POLAR_API_BASE`, swap the other three to prod-org values.
   - **Tokens/secrets NEVER in the repo** — Vercel env only. `403 insufficient_scope` on `/v1/webhooks/endpoints` = token created without webhook scopes.
3. `NEXT_PUBLIC_APP_URL=https://outchoke.lol` when the custom domain is attached.
4. Optional `WORKER_SECRET` guards manual POST /api/worker.

Vercel Hobby: crons limited to daily → vercel.json uses `0 3 * * *`; the /api/projects piggyback sweep keeps reconciliation fresh. On Pro, restore `* * * * *`.

## Gotchas learned the hard way

- **`content-visibility` ancestors make `position:fixed` relative to the slide box** — the iOS chart fullscreen overlay must stay portaled to `document.body`.
- **Tailwind %-padding resolves against the parent's width** — never put `p-[x%]` on size-constrained tiles; pad the child (see `Logo`).
- klinecharts v10: no `applyNewData` — `setDataLoader`; symbol must be a full identity `projectId:metric:tf` at init; dispose synchronously via cached module; `overrideYAxis({ gap, createRange })` is the knob for edge padding / headroom; no built-in fullscreen (native API + portal overlay).
- Next hoists metadata into `<body>` after hydration — client SEO sync must `document.querySelector`, not `document.head`.
- zsh doesn't word-split `$var` — `for f in $FILES` breaks sed sweeps; use a while-read loop.
- Playwright MCP needs Chrome at `/Applications/Google Chrome.app` — not installed; use project-local `node_modules/playwright` scripts instead (QA scripts historically in `/tmp/qa/*.mjs`, chromium from `~/Library/Caches/ms-playwright`).
- Mobile emulation QA: `newContext({ viewport, isMobile, hasTouch, colorScheme: "dark" })`; force iOS chart-overlay path with `addInitScript(() => { Element.prototype.requestFullscreen = undefined })`.
- Prod demo mode quirk: `/api/stream` + `/api/events` call `store.ensureInit()` so each instance runs its own demo generator — keep that.

## Conventions

- Language (2026-08-25): ONE money-in concept = **PUMP**. "votes"/"voted"/"donors"/"donators" wording is retired app-wide — user-facing copy says "$X pumped", "N pumps", "top pumpers", "pumper ranks" (`/u`), "last pumper". Legal pages keep the noun **"donation(s)"** on purpose: it carries the final/no-refunds stance.
- The old gift-sheet-open stat has no standalone chip anymore (it rolls into engagements/score). If you add metrics, PUMPS means exactly one thing: paid volume in.
- Internal identifiers keep legacy names ON PURPOSE — do not "fix" them: `receipts.kind='vote'`, `project_stats.votes/pumpOpens`, board fields `.votes/.clicks`, `donor_board`/`donorPage` RPCs, `lib/donor.ts`, `/api/project-donors`, `DonorOg`, `?voted=` success param, `outchoke-last-vote` storage key. The UI maps them to pump words at the edge.
- Copy: lowercase degen ("money talks · .lol walks", "prove you have hands"), NO refunds/18+ disclaimers intact on legal pages. `🫳` is the brand glyph (was ⛰️ pre-rename).
- Light mode = FLAT & SOLID (2026-08-26): zero box/drop shadows app-wide in light — enforced by a `html:not(.dark)` kill switch at the top of `globals.css` (`box-shadow: none !important`, drop-shadow filters stripped, `pump-pulse` animation off). Depth comes from `border-2` solid borders + solid fills, never `shadow-*`/`drop-shadow-*` classes for light. Dark keeps its glows/shadows untouched.
- Viewport scaling: today's sizes are FLOORS — charts/slide furniture grow with vh on bigger screens (`.chart-feed-h`, `.chart-details-h` in globals.css; plain CSS utilities because Tailwind v4 silently drops nested `max()/min()` arbitrary classes). Ranks rows/page scales with viewport height via `usePerPage`.
- Rebrand happened: outdoor.lol → outchoke.lol everywhere (storage keys `outchoke-*`, UA `outchoke.lol-crawler`).
- Commit style: conventional-ish one-liners. Push after commit; user tests on the Vercel URL, so **deploy after meaningful changes** (`vercel --prod --yes`). ⚠️ multiple agents share this working tree — re-read files before editing, commit fast, never assume your last read is current.
- QA before shipping: `bunx tsc --noEmit`, then a playwright probe for anything visual; clean build (`rm -rf .next`) before deploys when dev was running.
