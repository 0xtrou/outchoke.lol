# AGENTS.md — OUTCHOKE.LOL

Meta-leaderboard for the meme-SaaS wave: projects get listed (any root domain), users **PUMP** them with free POWER (claimed once a day, nothing is sold) and **CHOKE** them down (captcha-gated counter-action). Sign-in is email + 6-digit code. TikTok vertical feed, TikTok-live effects, live SSE everything, klinecharts power/choke candles. Degen lowercase copy everywhere — match the tone.

- **Storage**: Cloudflare D1 ONLY (database `outchoke`, schema in `migrations/`, data functions in `lib/store.ts` + `lib/db/auth.ts`). The app runs on Vercel, so it reaches D1 through the authenticated gateway Worker `outchoke-db` (`gateway/`, `lib/db/d1.ts` HTTP client: `OUTCHOKE_DB_URL` + `OUTCHOKE_DB_TOKEN`); only tests and the gateway hold a real D1 binding. No Redis, no demo mode. The board starts empty; the only seed data is the lore deck (`migrations/0002_prompt_deck.sql`).
- **POWER economy (2026-12-06: free):** one integer currency app-wide. Display PWR = stored amountCents-scale ÷ 10 (`toPower()` in `lib/power.ts`) — legacy rows render as equal-value PWR, candles/board folds untouched. Bands (`BANDS`, keys spice…whale) are SIZE classes for spend chips + FX; internal identifiers stay legacy on purpose: receipts kind `'grant'`, kind `'vote'`=spend, `.usdCents`. The ONLY way in is the **daily claim**: `DAILY_CLAIM_POWER` (100) once per account per Asia/Ho_Chi_Minh day (reset 00:00 UTC+7, no carry-over) via `/api/power/claim` → `lib/db/auth.ts#claimDaily` (unique per (sub, day)). Buying POWER and the one-time welcome claim are GONE — never re-add a purchase path. Wallet ops are account-private ledger rows (no events, no public projection). Legal pages keep the final/closed-loop/no-cash-value stance.
- **Prod**: Vercel (project `outchoke`, region `iad1`, no Git link; moved off Cloudflare Workers 2026-12-07; see DEPLOYMENT_GUIDE.md); canonical URL `https://opensource.solo.engineer/outchoke` (Next `basePath: "/outchoke"` from `lib/base-path.ts`; raw fetch/EventSource/`<a>`/`<img>`/location calls must prefix `BASE_PATH` themselves — `<Link>`/router/redirect/metadata get it from Next). The public URL is a rewrite in the solo.engineer repo (`packages/opensource/vercel.json`: `/outchoke*` -> `https://outchoke.vercel.app/outchoke*`). The legacy hosts (`outchoke.solo.engineer`, `outchoke.lol`, `www.outchoke.lol`) were dropped on purpose and must not come back; the Vercel project's only domain is its own `*.vercel.app`. The first Vercel setup (Supabase, MoonPay) is history (`docs/archive/`).
- **Deploy**: `bun run deploy [gateway|app|env]` (`scripts/deploy.ts` applies `deploy/production.json`: D1 migrations, the gateway Worker and its secret, the Vercel project settings/env, the production deploy), then `bun run deploy check` (diffs live state, exit 1 on drift). Manual only: no CI, no Git auto-deploy. Keep `deploy/production.json` in step with any dashboard change.
- **Repo**: `git@github.com:0xtrou/outchoke.lol.git` (private), branch `main`
- **Local dir**: `~/Workspace/Cabin/outdoor.lol` (folder kept the old name — filesystem only, don't rename casually)

## Commands

```bash
bun run dev            # dev on :3000 (user's preference — NOT npm run dev)
npm run build          # production build (turbopack)
bunx tsc --noEmit      # typecheck gate — always run before commit
bun run deploy         # gateway Worker + Vercel production deploy (manifest: deploy/production.json)
bun run deploy check   # live state vs manifest, exit 1 on drift
```

### Build/dev gotcha (recurring)
`npm run build` while dev is running **clobbers the shared `.next`** → phantom "module not found" errors, dead HMR, silently stale CSS/JS. Fix pattern:
```bash
pkill -f "next dev"; pkill -f "next-server"; rm -rf .next
# then either build or (nohup bun run dev >/tmp/outdoor-dev.log 2>&1 &)
```
If something renders wrong for no reason, do this FIRST before debugging.

## Stack

Next.js 15 App Router + Turbopack · TypeScript strict · Tailwind v4 (CSS-first tokens in `app/globals.css`, oklch) · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · klinecharts v10 · Cloudflare D1 over the gateway Worker's HTTP API (`lib/db/d1.ts`, no SDK) · Resend HTTP API for sign-in codes (`lib/email.ts`, raw fetch, no SDK) · dayjs+relativeTime for all time deltas (`lib/time.tsx` — moment-format output; do NOT add moment.js, it's legacy/maintenance). PostHog (`posthog-js`, `components/PostHogInit.tsx`: shared solo.engineer project via the `https://solo.engineer/ingest` proxy, `app: outchoke`, identify by `sub` never email, reset on sign-out, inputs masked in replays; token from `NEXT_PUBLIC_POSTHOG_TOKEN` at build). Zero other runtime deps on the client.

## Architecture principles (the WHY behind the map)

1. **One durable store: the D1 receipts ledger.** Every counter is DERIVED from `receipts` (append-only, IP-stamped) — either via projections (`project_stats`, `chart_buckets`, `donors`, folded by AFTER INSERT triggers in the same statement) or computed on read. There is no demo mode and no second backend. Any new state = a receipt kind or a projection column, never a side-channel store.

2. **POWER is the single currency — free, fail-closed gates.** POWER enters ONLY through the daily claim: `/api/power/claim` (session fail-closed) → `authStore.claimDaily(sub, claimDayKey(), DAILY_CLAIM_POWER)`, unique per (sub, Asia/Ho_Chi_Minh day). Pumps spend power ONLY through `/api/pump` → `spend_power`: session (fail-closed HMAC cookie) AND nonce-idempotency AND per-sub advisory-lock + folded-balance overdraft abort in one transaction. Chokes gate via `/api/choke` → `choke_consume`: session (fail-closed HMAC cookie) AND one-time captcha proof AND required message, atomic burn→cooldown→receipt→event in one transaction.

3. **Every action mints an SEO surface.** Each pump/choke receipt carries a public id (`rid = receipts.seq`) that resolves to `/receipts/:kind/:rid` — server-rendered per request (`dynamic = "force-dynamic"`), canonical, OG/twitter cards, JSON-LD breadcrumbs, and a dofollow backlink to the product's `/details` page. Receipt pages ARE the backlink-exchange flywheel: actions → indexable pages → links. Whitelist projection (`store.receiptPublic`) only — spend nonces, proofs, ip_hash never leave the DB.

4. **The main thread renders UI and mutates display state — NOTHING else.** All derives (board folds, re-ranks, ticker copy, stats, change-detection hashing) run through the **compute factory**: `lib/compute.ts` (one pooled worker + dispatch/timeouts/dead-worker failover) → `workers/compute.worker.ts` (thin host) → `lib/compute-jobs.ts` (the shared job registry — SAME code executes as the main-thread fallback, so workers blocked by CSP degrade speed, never freeze). Adding compute = register a job in `ComputeJobs` and call `compute.run(kind, payload, { fallback })`; hand-rolling another Worker or folding events inline is a regression. Bridge rules live in `hooks/useBoardEngine.ts`: 200ms burst buffer → one factory round-trip → one React commit; board/stats commits keep object identity when unchanged (memoized slides depend on it); App callbacks must dep on `engine.pushEvents`, never the engine object.

5. **Viewport-first rendering (X.com rule): first byte paints the real slide; everything slower buffers elsewhere.** Server pages build a full `Snapshot` (`store.listProjects()` + `latestEventId()`) and pass it as `initialSnapshot` — the shared registry seeds board state synchronously at hydration, so no spinner ever gates first paint; SSE/refetch merely reconciles. Reads go through **FastQuery** (`lib/fastquery.ts`): memory → IndexedDB tiers via `lib/idb.ts`, serve-cached-then-revalidate (`cachedFetch`) or emit-cache-now (`swr`). Write discipline is NOT optional: persists coalesce into a dirty map (latest-wins), flush as ONE `idb.setMany` transaction on idle/4s ceiling + hidden/pagehide, and skip-if-unchanged via the `util:hash` factory job — bursts cost ~zero storage ops. Precache consumers today: board snapshots (`FQ.snapshotKey`, seeds boots without SSR data) and OHLCV series per identity (30s TTL mirrors the CDN). One SSE stream per tab: when any `<App>` is mounted it OWNS ticker supply (worker-composed rows → `primeTickerEntries`; history seeded once via worker replay `{t:"board:replay"}` with an id-ring dupe-guard) while `SiteTickers`' private SSE/replay suspends (`suspendPrivateTicker`); it resumes for static pages on unmount. Adjacent-slide logos warm ahead via `new Image()`.

Cross-cutting: **realtime fan-out = the `events` table** — SSE polls `events WHERE id > since` every 1.5s per connection (~55s per connection, client reconnects with its cursor); monotonic AUTOINCREMENT cursors so reconnects never miss or replay; client dedupes by event id. Vote/choke events carry `{rid, receiptKind, ts, msg?, twHandle?}` so every live surface can deep-link to the receipt page. **Domains normalize to registrable root at every boundary** (submit/crawl/logo/ref/choke URL) — uniqueness enforced by key shape, not scattered checks.

## Architecture map

| Area | Files |
|---|---|
| Compute factory (off-main-thread computes) | `lib/compute.ts` (pooled worker, timeouts, failover), `workers/compute.worker.ts` (host), `lib/compute-jobs.ts` (shared job registry + board fold engine + fallback impls), `hooks/useBoardEngine.ts` (burst bridge) |
| FastQuery precache | `lib/fastquery.ts` (`cachedFetch`/`swr`/`peek`/`put`, coalesced skip-unchanged write-back), `lib/idb.ts` (IndexedDB KV, batched `setMany`) |
| Ledger store (D1) | `lib/db/d1.ts` (D1 interface + HTTP client for `gateway/` + `all/first/run/batch`), `lib/store.ts` (typed data functions), schema + triggers in `migrations/` |
| Email sign-in (OTP) | `lib/otp.ts` (pure: code gen, HMAC hash, constant-time check, expiry/attempt rules), `lib/email.ts` (Resend payload + send, fail-closed without `RESEND_API_KEY`), `lib/db/auth.ts` (storage interface: codes, accounts, daily claims — schema in `docs/schema-auth-claims.md`), `app/api/auth/email/{start,verify}`, `app/api/auth/{logout,me}`, `app/login` + `components/EmailSignIn.tsx`, `components/SignInButton.tsx`; session cookie `lib/session.ts` (HMAC, fail-closed) |
| Choke flow: sign-in → captcha → message+confirm → 302 to victim, 30s/IP cooldown | `app/api/choke/route.ts`, `app/api/choke/verify/route.ts`, `components/ChokeModal.tsx` |
| Pump flow + required message | `components/PumpSheet.tsx` + `MessageField.tsx` → `/api/pump` → `store.spendPower()`; free daily claim via `components/DailyClaim.tsx` → `/api/power/claim` |
| Receipt SEO pages (backlink flywheel) | `app/receipts/[rid]/page.tsx` (flat URL, kind resolved off the ledger), lookup `store.receiptPublicById` (whitelist-only), public id `rid = receipts.seq` |
| Embed widgets | `app/embed/[id]` (rank SVG), `app/embed/[id]/reviews` (premium iframe review widget — stars, verified pills, pagination, whole-card receipt links); both accept `?theme=light|dark` (default dark, light = flat-solid per globals rule); snippets on /details |
| OG share cards | `app/**/opengraph-image.tsx` routes → `components/og/{ProjectOg,ReceiptOg,DonorOg}.tsx`, fonts `lib/og-font.ts`, brand art `lib/brand-image.ts` |
| Time deltas / receipt links | `lib/time.tsx` — `timeAgo/timeFull/<TimeStamp>` (hydration-safe) + `receiptHref(kind,rid)`; dayjs, moment-format output |
| Randomize quote pools | `prompt_messages` table (1000×2 in `migrations/0002_prompt_deck.sql`), `lib/messages.ts`, `GET /api/messages?kind=` (fail-open, s-maxage 300) |
| Board engine (Web Worker) | `workers/board.worker.ts` — folds events off-thread; ALSO live-updates `lastDonor` on vote events (snapshot alone left strips stale) |
| Realtime | `app/api/stream/route.ts` (SSE) + `app/api/events` fallback, `hooks/useLive.ts`, `lib/tickerText.ts` preserves rid/receiptKind/ts through ticker entries |
| Daily claim | `lib/power.ts` (`DAILY_CLAIM_POWER`, `claimDayKey`, `nextClaimResetAt`), `lib/wallet.ts` (balance + claimed-today view), `app/api/power/{claim,balance,ledger}` |
| Domains | `lib/validate.ts` — ANY TLD allowed, normalized to ROOT domain, unique per root at submit |
| Site URL | `lib/site.ts` — `NEXT_PUBLIC_APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` (legacy) → localhost (origin only) + `BASE_PATH` = `SITE_URL`. No hardcoded prod domain. |
| Accounts | `accounts` keyed by `sub` (`u_…`), unique normalized `email` (sign-in key, never public) + generated public `handle` (`pumper_xxxxxx`), created on first verified code. Private, server-only. See `docs/schema-auth-claims.md`. |
| Logos | `app/api/logo/[id]` — s2 → DuckDuckGo ip3 → favicon.ico → brand-tile SVG (never 404s). |

UI: `components/App.tsx` (root client; SEO head sync effect, FX dispatch only), `Feed.tsx`, `ProjectSlide.tsx`/`ProjectStage.tsx` (slide + last-pumper strip), `Candles.tsx` (one chart everywhere; fullscreen = native API + body-portaled overlay for iOS), `Leaderboard.tsx`, `SiteTickers.tsx` (layout-level marquee + activity), `ActivityTicker.tsx` (2 rows every screen; entries link to receipts when rid present), `Ticker.tsx` (live entries retarget to receipts, rank entries keep pointing at details).

## OG image practice (every shareable route)

Every crawlable page gets an `opengraph-image.tsx` next to its `page.tsx` — Next auto-wires the `<meta property="og:image">`; never hand-set `openGraph.images`. The rules:

- **Clone the live UI, don't invent**: each OG component (`components/og/*.tsx`) is a 1:1 dark-mode clone of its on-site stage/card at 1200×630 — card-in-frame layout (1060×566 rounded card on INK bg), same tiles, same pills. When the on-site design changes, update the OG twin.
- **Lucide vectors, not emoji** (2026-08-26): satori can't run React lucide components — inline them as data-URI SVG strings via the `lucide()` helper pattern in `ProjectOg.tsx`/`DonorOg.tsx`.
- **Fonts**: always `fonts: await getOgFonts()` (`lib/og-font.ts`) — never rely on system fonts; brand art via `HAND_URI` from `lib/brand-image.ts`.
- **`export const dynamic = "force-dynamic"`** on DB-reading OG routes (D1 only exists at request time). Data comes from the same store functions as the page (`store.*`), fail-open to a graceful fallback card (e.g. DonorOg falls back to key slice) — an OG route must never 500.
- **Names with embedded emails**: donor display arrives as `"name (truncated@email)"` — parse it apart for hero/sub lines instead of wrapping the whole string (nested parens read as broken).
- **Text overflow is manual**: satori has no ellipsis/auto-fit — clamp long strings yourself (`clamp()` in DonorOg) and shrink hero font when name length grows.

## Security model — DO NOT TOUCH (fail-closed by design)

- POWER credits **only** from `/api/power/claim` (daily, unique per account per Asia/Ho_Chi_Minh day). There is no payment surface; never add one.
- Chokes credit **only** through `/api/choke` with (1) a verified session cookie — HMAC-signed by `lib/session.ts`, fail-closed verify, no session = 401 even with a valid captcha proof; (2) a one-time proof from `/api/choke/verify`; (3) a non-empty message; per-IP 30s cooldown. All gates enforced server-side; the modal mirrors them for UX only.
- **Sign-in is email OTP, server-owned**: `/api/auth/email/start` (per-IP + per-email rate limits, generic response, code stored only as HMAC, 10-min TTL) → `/api/auth/email/verify` (attempt counted before a constant-time compare, max 5 per code, single-use consume, account find-or-create by normalized email) → signed `ock_session` cookie. No third-party identity provider.
- CSP (prod only): `worker-src 'self' blob:` is REQUIRED (Next bundles workers as blob:) — removing it blanks the feed. `connect-src 'self'` — browser never talks to the database or Resend directly. `form-action 'self' https://opensource.solo.engineer https://outchoke.vercel.app https://outchoke.solo.engineer https://outchoke.lol https://www.outchoke.lol` — choke form actions must stay RELATIVE (`/api/choke`); absolute actions to our own prod hosts are allowlisted after the preview-deploy incident.
- Rate limits in `lib/ratelimit.ts` (one atomic D1 upsert per hit, IP hashes salted with `AUTH_SECRET`). D1 has no public endpoint: only the `outchoke-db` gateway Worker (bearer token, constant-time compare) reaches it. Never add an API that runs caller-supplied SQL.

## Env / deploy state

See **DEPLOYMENT_GUIDE.md** for the operator runbook (secrets, deploy, sign-in, daily claim, post-deploy probes). Quick state:

- D1 `outchoke` (id in `deploy/production.json`), migrations applied by `bun run deploy` (`migrate` alone). Platform secrets generated into gitignored `.deploy/secrets.json`, set on Vercel (`AUTH_SECRET`, `WORKER_SECRET`, `CRON_SECRET`, `INDEXNOW_KEY`, `OUTCHOKE_DB_TOKEN`) and the gateway (`OUTCHOKE_DB_TOKEN`).
- **Sign-in = email + 6-digit code** (2026-12-06). X login was removed entirely; the public @_solo_engineer brand links stay.
- **No payments.** The payment processor integration and every purchase route/env var were removed 2026-12-06 (history in `docs/archive/`).

## Gotchas learned the hard way

- **`content-visibility` ancestors make `position:fixed` relative to the slide box** — the iOS chart fullscreen overlay must stay portaled to `document.body`.
- **Tailwind %-padding resolves against the parent's width** — never put `p-[x%]` on size-constrained tiles; pad the child (see `Logo`).
- klinecharts v10: no `applyNewData` — `setDataLoader`; symbol must be a full identity `projectId:metric:tf` at init; dispose synchronously via cached module; `overrideYAxis({ gap, createRange })` is the knob for edge padding / headroom; no built-in fullscreen (native API + portal overlay).
- Next hoists metadata into `<body>` after hydration — client SEO sync must `document.querySelector`, not `document.head`.
- zsh doesn't word-split `$var` — `for f in $FILES` breaks sed sweeps; use a while-read loop.
- Playwright MCP needs Chrome at `/Applications/Google Chrome.app` — not installed; use project-local `node_modules/playwright` scripts instead (QA scripts historically in `/tmp/qa/*.mjs`, chromium from `~/Library/Caches/ms-playwright`).
- Mobile emulation QA: `newContext({ viewport, isMobile, hasTouch, colorScheme: "dark" })`; force iOS chart-overlay path with `addInitScript(() => { Element.prototype.requestFullscreen = undefined })`.
- **CSP `form-action` vs absolute actions**: a build that resolves the choke form target through `NEXT_PUBLIC_APP_URL` (e.g. preview deploys) violates `form-action 'self'` because the document origin differs from the post origin. Fix is BOTH: keep form actions relative AND allowlist our own prod hosts in next.config.ts (done 2026-08-26).
- **SQLite upsert from SELECT needs `WHERE 1`**: `INSERT … SELECT … ON CONFLICT DO …` is a parse error without a WHERE clause on the SELECT.
- **dayjs not moment**: moment.js is maintenance-mode legacy; `lib/time.tsx` wraps dayjs+relativeTime for moment-format output. `<TimeStamp>` renders the deterministic full-timestamp on SSR then swaps to the live delta after mount (`suppressHydrationWarning`) — don't "fix" that mismatch, it's intentional.
- Schema changes = a NEW numbered file in `migrations/` (`npx wrangler d1 migrations create outchoke <name> -c gateway/wrangler.jsonc`); never edit an applied migration.

## Conventions

- **Auth & identity (2026-12-06):** email sign-in is REQUIRED for every action (claim/pump/choke/submit) — all enforced server-side, fail-closed. Public display of identity is OPT-IN per action (`show` flag), **default ANON**: opted-in actions show the account's generated public `@handle` (never the email); chokes carry `twHandle` on public surfaces only when opted in (receipts keep `twId`=sub internally for moderation; legacy key names kept); pumps resolve display server-side at spend (`show` → `@handle` → `spend_power p_name`) — client-sent names are ignored (anti-spoof). No avatars. Legacy donor email-mask display stays for pre-auth receipts.
- Language (2026-08-25): ONE money-in concept = **PUMP**. "votes"/"voted"/"donors"/"donators" wording is retired app-wide — user-facing copy says "$X pumped", "N pumps", "top pumpers", "pumper ranks" (`/u`), "last pumper". Legal pages describe POWER as free, closed-loop, no cash value, spends final.
- The old gift-sheet-open stat has no standalone chip anymore (it rolls into engagements/score). If you add metrics, PUMPS means exactly one thing: paid volume in.
- Internal identifiers keep legacy names ON PURPOSE — do not "fix" them: `receipts.kind='vote'`, `project_stats.votes/pumpOpens`, board fields `.votes/.clicks`, `donorBoard`/`donorPage` store functions, `lib/donor.ts`, `/api/project-donors`, `DonorOg`, `?voted=` success param, `outchoke-last-vote` storage key. The UI maps them to pump words at the edge.
- Receipt URLs are FLAT: `/receipts/:rid` only — no kind segment. Public receipt id = `rid = receipts.seq` (gappy by design — opaque enough, immutable, never reuse nonces or proofs as URLs). Kind resolves server-side off the ledger (`store.receiptPublicById` → allowlist select + whitelisted `receipt_public` projection). Legacy kinded links 301-redirect via next.config redirects. One shared helper: `receiptHref(kind, rid)` in `lib/time.tsx` (kind arg kept for call-site ergonomics, ignored by URL shape).
- Listings are receipts too (2026-08-27): `submit_project` mints `receipts.kind='submit'` (tagline = `payload.msg`) + an rid-bearing event atomically with the project insert → `/receipts/submit/:rid`, OG twin variant, RSS/sitemap inclusion, app-wide ticker streaming (`isTickerEvent('submit')`). Display rides the anon rule: `payload.uid` only; `payload.twId` is moderation-internal, never projected. The `receipts.kind` CHECK must stay a superset of the live allowlist.
- Listings are receipts too (2026-08-27, branch `feat/listing-stream`): `submit_project` mints `receipts.kind='submit'` (tagline = `payload.msg`) + an rid-bearing `events` row atomically with the project insert → `/receipts/submit/:rid`, its own OG variant via the shared `ReceiptOg` twin, RSS/sitemap inclusion, and app-wide ticker streaming (`isTickerEvent('submit')`). Display rides the anon rule: `payload.uid` only; `payload.twId` is moderation-internal, never projected. `receipts_kind_check` must stay a superset of the live allowlist before re-adding.
- Messages are REQUIRED on both pumps and chokes (client + server enforced). Choke receipts carry `payload.twHandle/twId` from the session; history/testimonial surfaces show `@handle` for logged-in chokes instead of "anon".
- Unit word is **power/POWER only** (2026-08-27) — never render the abbreviation "PWR" anywhere user-facing (components, RSS, OG images, toasts, console docs). Lowercase in degen copy, uppercase in formal/legal contexts. Internal identifiers (`toPower`, `powerStored`, `MIN_SPEND_POWER`) unaffected.
- **Shorthand ban (2026-08-27):** user-facing copy writes **you/your** in full — never "u"/"ur" (components, API error messages, page metadata, SQL seed quotes). Slang lives in voice/rhythm, not dropped vowels. Code identifiers and the `/u/*` pumper-profile route are unaffected and must never be rewritten by tone passes.
- Copy: lowercase degen ("money talks · .lol walks", "prove you have hands"), free-credit/final/18+ disclaimers intact on legal pages.
- **Icons, not emoji (2026-08-27) — HARD RULE:** no rendered pictographic emoji anywhere in the app (components, pages, tickers, effects, OG images, embed/Logo SVGs, seed data). Use `lib/icons.ts` (`PROJECT_ICON_KEYS`, `IconToken`, `projectIcon`/`iconForToken`) + `components/IconGlyph.tsx` (`IconGlyph`/`ProjectGlyph`/`TierGlyph`) for all iconography; named `lucide-react` imports elsewhere. ALL rank/podium/rank-number displays use `components/RankBadge.tsx` exactly — never re-invent medals. Satori/OG and standalone-SVG surfaces can't run React lucide: inline SVG paths / data-URIs instead (see `HAND_URI`, logo fallback). DB: `projects.emoji` stores an icon KEY (column keeps the legacy name ON PURPOSE). Submit API takes `{icon}`. Legacy/garbage values render the neutral `package` glyph at runtime — never raw emoji.
- Light mode = FLAT & SOLID (2026-08-26): zero box/drop shadows app-wide in light — enforced by a `html:not(.dark)` kill switch at the top of `globals.css` (`box-shadow: none !important`, drop-shadow filters stripped, `pump-pulse` animation off). Depth comes from `border-2` solid borders + solid fills, never `shadow-*`/`drop-shadow-*` classes for light. Dark keeps its glows/shadows untouched.
- Viewport scaling: today's sizes are FLOORS — charts/slide furniture grow with vh on bigger screens (`.chart-feed-h`, `.chart-details-h` in globals.css; plain CSS utilities because Tailwind v4 silently drops nested `max()/min()` arbitrary classes). Ranks rows/page scales with viewport height via `usePerPage`.
- Rebrand happened: outdoor.lol → outchoke.lol everywhere (storage keys `outchoke-*`, UA `outchoke.lol-crawler`).
- Commit style: conventional-ish one-liners. **Deploy after meaningful changes** with `bun run deploy` from an up-to-date `main` checkout (never from a stale worktree). NOTE: multiple agents share this working tree — re-read files before editing, commit fast, never assume your last read is current.
- QA before shipping: `bunx tsc --noEmit`, then a playwright probe for anything visual; clean build (`rm -rf .next`) before deploys when dev was running.
