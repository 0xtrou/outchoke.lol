# AGENTS.md — OUTCHOKE.LOL

Meta-leaderboard for the meme-SaaS wave: projects get listed (any root domain), users **PUMP** them with real USD (MoonPay Commerce, crypto rail) and **CHOKE** them down (captcha-gated counter-action). TikTok vertical feed, TikTok-live effects, live SSE everything, klinecharts $/choke candles. Degen lowercase copy everywhere — match the tone.

- **Storage**: Supabase Postgres ONLY (`supabase/` — see supabase/AGENTS.md). No Redis, no demo mode. Day-one board = seed.sql rows; `purge_seeds()` before launch.
- **POWER economy (2026-08-27):** one integer currency app-wide. Display PWR = stored amountCents-scale ÷ 10 (`toPower()` in `lib/power.ts`) — legacy USD rows render as equal-value PWR, candles/board folds untouched. Bands (`BANDS`, keys spice…whale) are SIZE classes for top-ups + FX; internal identifiers stay legacy on purpose: receipts kind `'pack'`/`'grant'`, kind `'vote'`=spend, `.usdCents`, MOONPAY_PAYLINKS env keys (legacy POLAR_PRODUCTS retired 2026-08-28, Polar rejected the merchant account). Wallet ops are account-private ledger rows (no events, no public projection); welcome claim = once-per-account 100 PWR, claimable anytime, never auto-granted (amount lives server-side in `grant_signup_power`; `SIGNUP_CLAIM_POWER` is its display mirror — migration 20260829000001 bumped it 25→100). Adding/changing free-power grants → follow **GRANT_OFFER_GUIDE.md**. Legal pages keep final/no-refunds stance + closed-loop/no-cash-out clause; disputes void remaining balance.
- **Prod**: https://outchoke.vercel.app — canonical alias, auto-served by the **`outchoke`** project's production deployments (owner `khangtd09s-projects`). Deploy target is the project named **`outchoke`** — it holds ALL env vars (Supabase/MoonPay). If `vercel ls` shows any other project, relink first: `vercel link --yes --project outchoke`. (An env-less orphan `outdoor.lol` was created+deleted 2026-08-26 — deploying to a project without env vars = empty board + `/product/*/details` 404s.)
- **Deploy**: deploying to the `outchoke` project auto-aliases `outchoke.vercel.app` to the fresh build — no manual alias dance needed. If you ever see drift anyway: copy the newest 'Production / Ready' URL from `vercel ls`, then `vercel alias set <url> outchoke.vercel.app`.
  `outchoke-khangtd09s-projects.vercel.app` was removed as redundant; `outdoorlol-git-main-*` stays (branch previews). `www.outchoke.lol` IS bound (2026-09-02) and is the canonical webhook host — the hel.io webhook posts to `https://www.outchoke.lol/api/webhook/moonpay`.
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

Next.js 15 App Router + Turbopack · TypeScript strict · Tailwind v4 (CSS-first tokens in `app/globals.css`, oklch) · shadcn/ui + Radix · next-themes (dark default) · sonner · lucide · klinecharts v10 · Supabase Postgres via raw-fetch REST (`lib/supabase.ts`, service-key only, no SDK) · MoonPay Commerce (raw fetch, no SDK) · dayjs+relativeTime for all time deltas (`lib/time.tsx` — moment-format output; do NOT add moment.js, it's legacy/maintenance). Zero other runtime deps on the client; server exception: `postgres` driver (`lib/pgbus.ts`) for LISTEN/NOTIFY realtime push.

## Architecture principles (the WHY behind the map)

1. **One durable store: the Supabase receipts ledger.** Every counter is DERIVED from `receipts` (append-only, IP-stamped) — either live via RPCs over projections (`project_stats`, `chart_buckets`, folded by pg_cron aggregators every 5s) or computed on read. There is no demo mode and no second backend; day-one board = flagged rows in `seed.sql` until `purge_seeds()` fires at launch. Any new state = a receipt kind or a projection column, never a side-channel store.

2. **POWER is the single currency — three fail-closed gates.** Money becomes POWER ONLY from the MoonPay Commerce webhook → `grant_pack_power` (bearer-token + raw-body HMAC verified upstream, idempotent on charge id, sizes re-derived from server band config; `additionalJSON.sub` stamped server-side at charge creation is the only wallet key accepted). Pumps spend power ONLY through `/api/pump` → `spend_power`: X session (fail-closed HMAC cookie) AND nonce-idempotency AND per-sub advisory-lock + folded-balance overdraft abort in one transaction. Chokes still gate via `/api/choke` → `choke_consume`: X login session (fail-closed HMAC cookie) AND one-time captcha proof AND required message, atomic burn→cooldown→receipt→event in one transaction.

3. **Every action mints an SEO surface.** Each pump/choke receipt carries a public id (`rid = receipts.seq`) that resolves to `/receipts/:kind/:rid` — SSR+ISR, canonical, OG/twitter cards, JSON-LD breadcrumbs, and a dofollow backlink to the product's `/details` page. Receipt pages ARE the backlink-exchange flywheel: actions → indexable pages → links. Whitelist projection (`receipt_public`) only — checkout ids, proofs, ip_hash never leave the DB.

4. **The main thread renders UI and mutates display state — NOTHING else.** All derives (board folds, re-ranks, ticker copy, stats, change-detection hashing) run through the **compute factory**: `lib/compute.ts` (one pooled worker + dispatch/timeouts/dead-worker failover) → `workers/compute.worker.ts` (thin host) → `lib/compute-jobs.ts` (the shared job registry — SAME code executes as the main-thread fallback, so workers blocked by CSP degrade speed, never freeze). Adding compute = register a job in `ComputeJobs` and call `compute.run(kind, payload, { fallback })`; hand-rolling another Worker or folding events inline is a regression. Bridge rules live in `hooks/useBoardEngine.ts`: 200ms burst buffer → one factory round-trip → one React commit; board/stats commits keep object identity when unchanged (memoized slides depend on it); App callbacks must dep on `engine.pushEvents`, never the engine object.

5. **Viewport-first rendering (X.com rule): first byte paints the real slide; everything slower buffers elsewhere.** Server pages build a full `Snapshot` (`store.listProjects()` + `latestEventId()`) and pass it as `initialSnapshot` — the shared registry seeds board state synchronously at hydration, so no spinner ever gates first paint; SSE/refetch merely reconciles. Reads go through **FastQuery** (`lib/fastquery.ts`): memory → IndexedDB tiers via `lib/idb.ts`, serve-cached-then-revalidate (`cachedFetch`) or emit-cache-now (`swr`). Write discipline is NOT optional: persists coalesce into a dirty map (latest-wins), flush as ONE `idb.setMany` transaction on idle/4s ceiling + hidden/pagehide, and skip-if-unchanged via the `util:hash` factory job — bursts cost ~zero storage ops. Precache consumers today: board snapshots (`FQ.snapshotKey`, seeds boots without SSR data) and OHLCV series per identity (30s TTL mirrors the CDN). One SSE stream per tab: when any `<App>` is mounted it OWNS ticker supply (worker-composed rows → `primeTickerEntries`; history seeded once via worker replay `{t:"board:replay"}` with an id-ring dupe-guard) while `SiteTickers`' private SSE/replay suspends (`suspendPrivateTicker`); it resumes for static pages on unmount. Adjacent-slide logos warm ahead via `new Image()`.

Cross-cutting: **realtime fan-out = the `events` table** — SSE polls `read_events(since)` 900ms hot / 2.5s idle per connection; monotonic bigserial cursors so reconnects never miss or replay; client dedupes by event id. Vote/choke events carry `{rid, receiptKind, ts, msg?, twHandle?}` so every live surface can deep-link to the receipt page. **Domains normalize to registrable root at every boundary** (submit/crawl/logo/ref/choke URL) — uniqueness enforced by key shape, not scattered checks.

## Architecture map

| Area | Files |
|---|---|
| Compute factory (off-main-thread computes) | `lib/compute.ts` (pooled worker, timeouts, failover), `workers/compute.worker.ts` (host), `lib/compute-jobs.ts` (shared job registry + board fold engine + fallback impls), `hooks/useBoardEngine.ts` (burst bridge) |
| FastQuery precache | `lib/fastquery.ts` (`cachedFetch`/`swr`/`peek`/`put`, coalesced skip-unchanged write-back), `lib/idb.ts` (IndexedDB KV, batched `setMany`) |
| Ledger store (raw-fetch REST, service key) | `lib/supabase.ts` (`rpc`/`rest`), all state via RPCs in `supabase/migrations/` |
| Twitter session auth | `lib/session.ts` (HMAC cookie, fail-closed), `app/api/auth/{login,callback,logout,me}` (Supabase-Auth PKCE proxied server-side), `components/TwitterButton.tsx` |
| Choke flow: X login → captcha → message+confirm → 302 to victim, 30s/IP cooldown | `app/api/choke/route.ts`, `app/api/choke/verify/route.ts`, `components/ChokeModal.tsx` |
| Pump flow + required message | `components/GiftBar.tsx` + `MessageField.tsx` → `/api/pump` → `spend_power(p_msg)`; top-ups via `app/api/checkout` (identity in MoonPay `additionalJSON`) → `app/api/webhook/moonpay` → `grant_pack_power` |
| Receipt SEO pages (backlink flywheel) | `app/receipts/[rid]/page.tsx` (flat URL, kind resolved off the ledger), lookup RPC `receipt_public` (whitelist-only), public id `rid = receipts.seq` |
| Embed widgets | `app/embed/[id]` (rank SVG), `app/embed/[id]/reviews` (premium iframe review widget — stars, verified pills, pagination, whole-card receipt links); both accept `?theme=light|dark` (default dark, light = flat-solid per globals rule); snippets on /details |
| OG share cards | `app/**/opengraph-image.tsx` routes → `components/og/{ProjectOg,ReceiptOg,DonorOg}.tsx`, fonts `lib/og-font.ts`, brand art `lib/brand-image.ts` |
| Time deltas / receipt links | `lib/time.tsx` — `timeAgo/timeFull/<TimeStamp>` (hydration-safe) + `receiptHref(kind,rid)`; dayjs, moment-format output |
| Randomize quote pools | `prompt_messages` table (500×2 in seed.sql), `get_random_prompt` RPC, `GET /api/messages?kind=` (fail-open, s-maxage 300) |
| Board engine (Web Worker) | `workers/board.worker.ts` — folds events off-thread; ALSO live-updates `lastDonor` on vote events (snapshot alone left strips stale) |
| Realtime | `app/api/stream/route.ts` (SSE) + `app/api/events` fallback, `hooks/useLive.ts`, `lib/tickerText.ts` preserves rid/receiptKind/ts through ticker entries |
| Payments | `lib/moonpay.ts` (charge create + bearer/X-Signature HMAC verify), `app/api/checkout`, `app/api/webhook/moonpay` |
| Domains | `lib/validate.ts` — ANY TLD allowed, normalized to ROOT domain, unique per root at submit |
| Site URL | `lib/site.ts` — `NEXT_PUBLIC_APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → localhost. No hardcoded prod domain. |
| Logos | `app/api/logo/[id]` — s2 → DuckDuckGo ip3 → favicon.ico → brand-tile SVG (never 404s). |

UI: `components/App.tsx` (root client; SEO head sync effect, FX dispatch only), `Feed.tsx`, `ProjectSlide.tsx`/`ProjectStage.tsx` (slide + last-pumper strip), `Candles.tsx` (one chart everywhere; fullscreen = native API + body-portaled overlay for iOS), `Leaderboard.tsx`, `SiteTickers.tsx` (layout-level marquee + activity), `ActivityTicker.tsx` (2 rows every screen; entries link to receipts when rid present), `Ticker.tsx` (live entries retarget to receipts, rank entries keep pointing at details).

## OG image practice (every shareable route)

Every crawlable page gets an `opengraph-image.tsx` next to its `page.tsx` — Next auto-wires the `<meta property="og:image">`; never hand-set `openGraph.images`. The rules:

- **Clone the live UI, don't invent**: each OG component (`components/og/*.tsx`) is a 1:1 dark-mode clone of its on-site stage/card at 1200×630 — card-in-frame layout (1060×566 rounded card on INK bg), same tiles, same pills. When the on-site design changes, update the OG twin.
- **Lucide vectors, not emoji** (2026-08-26): satori can't run React lucide components — inline them as data-URI SVG strings via the `lucide()` helper pattern in `ProjectOg.tsx`/`DonorOg.tsx`.
- **Fonts**: always `fonts: await getOgFonts()` (`lib/og-font.ts`) — never rely on system fonts; brand art via `HAND_URI` from `lib/brand-image.ts`.
- **Node runtime + `export const revalidate`**: edge ignores revalidate and freezes the image at build time. Data comes from the same store RPCs as the page (`store.*`), fail-open to a graceful fallback card (e.g. DonorOg falls back to key slice) — an OG route must never 500.
- **Names with embedded emails**: donor display arrives as `"name (truncated@email)"` — parse it apart for hero/sub lines instead of wrapping the whole string (nested parens read as broken).
- **Text overflow is manual**: satori has no ellipsis/auto-fit — clamp long strings yourself (`clamp()` in DonorOg) and shrink hero font when name length grows.

## Security model — DO NOT TOUCH (fail-closed by design)

- Top-ups credit **only** from `POST /api/webhook/moonpay`: dual-layer verify (Bearer shared token + `X-Signature` HMAC-SHA256 hex of the RAW body, timing-safe), idempotent on the MoonPay charge id (`grant_pack_power` unique index), power re-derived from server band config — never from payload amounts. The wallet key (`sub`) rides `additionalJSON` stamped server-side at charge creation; client-sent identity is ignored (anti-spoof). Lifecycle guard: created/pending/expired-named events are ignored, only confirmation-shaped payloads grant.
- Chokes credit **only** through `/api/choke` with (1) a verified X session cookie — HMAC-signed by `lib/session.ts`, fail-closed verify, no session = 401 even with a valid captcha proof; (2) a one-time proof from `/api/choke/verify`; (3) a non-empty message; per-IP 30s cooldown. All gates enforced server-side; the modal mirrors them for UX only.
- **X login is server-owned**: browser hits `/api/auth/login` → x.com authorize with our confidential `X_CLIENT_ID`/`X_CLIENT_SECRET` → `/api/auth/x/callback` exchanges PKCE server-side (HTTP Basic). All credentials stay server-only; access tokens are discarded — only identity (sub/handle/avatar) is kept in the signed session cookie.
- CSP (prod only): `worker-src 'self' blob:` is REQUIRED (Next bundles workers as blob:) — removing it blanks the feed. `connect-src 'self'` — browser never talks to MoonPay or Supabase directly. `form-action 'self' https://outchoke.vercel.app https://outchoke.lol` — choke form actions must stay RELATIVE (`/api/choke`); absolute actions to our own prod hosts are allowlisted after the preview-deploy incident.
- Rate limits in `lib/ratelimit.ts`. RLS stays ON with ZERO policies on every table — service key bypasses; adding anon/authed policies is a security regression.

## Env / deploy state

See **DEPLOYMENT_GUIDE.md** for the full operator runbook (env vars, Supabase migrations/seed, Twitter/X + Supabase provider setup, MoonPay sandbox→prod flip, Vercel, post-deploy probes). Quick state:

- Supabase project `outchoke-ledger` linked via `supabase/config.toml`; all migrations through `20260830000003_webhook_security_wallet.sql` applied AND recorded (0829000008/0830000002/0830000003 were applied via raw SQL during the 08-29 incident and only backfilled into `schema_migrations` on 2026-09-02); `prompt_messages` seeded 500×2 on remote.
- **X login is DIRECT OAuth 2.0 + PKCE** (2026-08-26): `/api/auth/login` → x.com authorize with our confidential `X_CLIENT_ID`/`X_CLIENT_SECRET`, callback at `/api/auth/x/callback` verifies state + exchanges server-side + mints the HMAC session cookie. NO Supabase Auth — hosted GoTrue's x-provider breaks on PKCE state length (supabase#41705); `lib/auth-x.ts` documents why. Callback failures log to the `auth_debug` table (`x:*` tags).
- **MoonPay Commerce is the top-up rail (2026-08-28)** — Polar account was rejected; `lib/polar.ts` + `/api/webhook/polar` + `/api/u/polar-link` DELETED. Env: `MOONPAY_API_KEY` (public, query param), `MOONPAY_API_SECRET` (bearer), `MOONPAY_WEBHOOK_TOKEN` (shared token, ALSO the captcha HMAC secret fallback), `MOONPAY_PAYLINKS` (JSON band→paylink id), `MOONPAY_API_BASE` (unset = prod `api.hel.io`; sandbox = `https://api.dev.hel.io` + dev keys). Webhook created in dashboard (Developers → Webhooks), scoped to the band paylinks; 12 auto-retries + dashboard replay are safe via idempotent grants. Sandbox→prod flip = swap all five values together in Vercel. `NEXT_PUBLIC_APP_URL` unchanged; tokens/secrets NEVER in repo — Vercel env only.

## Gotchas learned the hard way

- **`content-visibility` ancestors make `position:fixed` relative to the slide box** — the iOS chart fullscreen overlay must stay portaled to `document.body`.
- **Tailwind %-padding resolves against the parent's width** — never put `p-[x%]` on size-constrained tiles; pad the child (see `Logo`).
- klinecharts v10: no `applyNewData` — `setDataLoader`; symbol must be a full identity `projectId:metric:tf` at init; dispose synchronously via cached module; `overrideYAxis({ gap, createRange })` is the knob for edge padding / headroom; no built-in fullscreen (native API + portal overlay).
- Next hoists metadata into `<body>` after hydration — client SEO sync must `document.querySelector`, not `document.head`.
- zsh doesn't word-split `$var` — `for f in $FILES` breaks sed sweeps; use a while-read loop.
- Playwright MCP needs Chrome at `/Applications/Google Chrome.app` — not installed; use project-local `node_modules/playwright` scripts instead (QA scripts historically in `/tmp/qa/*.mjs`, chromium from `~/Library/Caches/ms-playwright`).
- Mobile emulation QA: `newContext({ viewport, isMobile, hasTouch, colorScheme: "dark" })`; force iOS chart-overlay path with `addInitScript(() => { Element.prototype.requestFullscreen = undefined })`.
- Prod demo mode quirk: REMOVED — Supabase is the only store; `/api/stream` + `/api/events` `ensureInit()` calls are now no-op safety.
- **CSP `form-action` vs absolute actions**: a build that resolves the choke form target through `NEXT_PUBLIC_APP_URL` (e.g. preview deploys) violates `form-action 'self'` because the document origin differs from the post origin. Fix is BOTH: keep form actions relative AND allowlist our own prod hosts in next.config.ts (done 2026-08-26).
- **`supabase db query --file` resolves relative paths against the project root, not cwd** — pass absolute paths. Multi-statement files only surface the LAST result set; verify with one statement per file.
- **dayjs not moment**: moment.js is maintenance-mode legacy; `lib/time.tsx` wraps dayjs+relativeTime for moment-format output. `<TimeStamp>` renders the deterministic full-timestamp on SSR then swaps to the live delta after mount (`suppressHydrationWarning`) — don't "fix" that mismatch, it's intentional.
- Seed data goes ONLY in `seed.sql`; `prompt_messages` rows are reference config WITHOUT `is_seed` flags so `purge_seeds()` can never eat them.

## Conventions

- **Auth & identity (2026-08-27):** X sign-in is REQUIRED for every action (pump/choke/submit) — all enforced server-side, fail-closed. Public display of identity is OPT-IN per action (`show` flag), **default ANON**: chokes carry `twHandle/twAvatar` on public surfaces only when opted in (receipts keep full identity internally for moderation; `receipt_public` gates on `payload.show` — pump rows instead derive the handle from the server-stamped `@name` opt-in marker, migration 20260828000015); pumps resolve display server-side at spend (`show` → `@handle`+avatar in spend metadata → `spend_power p_name/p_avatar`) — client-sent names are ignored (anti-spoof). Avatar URLs hard-whitelisted to `https://pbs.twimg.com/profile_images/*`. Legacy donor email-mask display stays for pre-auth receipts.
- Language (2026-08-25): ONE money-in concept = **PUMP**. "votes"/"voted"/"donors"/"donators" wording is retired app-wide — user-facing copy says "$X pumped", "N pumps", "top pumpers", "pumper ranks" (`/u`), "last pumper". Legal pages keep the noun **"donation(s)"** on purpose: it carries the final/no-refunds stance.
- The old gift-sheet-open stat has no standalone chip anymore (it rolls into engagements/score). If you add metrics, PUMPS means exactly one thing: paid volume in.
- Internal identifiers keep legacy names ON PURPOSE — do not "fix" them: `receipts.kind='vote'`, `project_stats.votes/pumpOpens`, board fields `.votes/.clicks`, `donor_board`/`donorPage` RPCs, `lib/donor.ts`, `/api/project-donors`, `DonorOg`, `?voted=` success param, `outchoke-last-vote` storage key. The UI maps them to pump words at the edge.
- Receipt URLs are FLAT: `/receipts/:rid` only — no kind segment. Public receipt id = `rid = receipts.seq` (gappy by design — opaque enough, immutable, never reuse checkout ids or proofs as URLs). Kind resolves server-side off the ledger (`store.receiptPublicById` → allowlist select + whitelisted `receipt_public` projection). Legacy kinded links 301-redirect via next.config redirects. One shared helper: `receiptHref(kind, rid)` in `lib/time.tsx` (kind arg kept for call-site ergonomics, ignored by URL shape).
- Listings are receipts too (2026-08-27): `submit_project` mints `receipts.kind='submit'` (tagline = `payload.msg`) + an rid-bearing event atomically with the project insert → `/receipts/submit/:rid`, OG twin variant, RSS/sitemap inclusion, app-wide ticker streaming (`isTickerEvent('submit')`). Display rides the anon rule: `payload.uid` only; `payload.twId` is moderation-internal, never projected. Widen `receipts_kind_check` against the LIVE allowlist (include `visit`), never a stale migration's list.
- Listings are receipts too (2026-08-27, branch `feat/listing-stream`): `submit_project` mints `receipts.kind='submit'` (tagline = `payload.msg`) + an rid-bearing `events` row atomically with the project insert → `/receipts/submit/:rid`, its own OG variant via the shared `ReceiptOg` twin, RSS/sitemap inclusion, and app-wide ticker streaming (`isTickerEvent('submit')`). Display rides the anon rule: `payload.uid` only; `payload.twId` is moderation-internal, never projected. `receipts_kind_check` must stay a superset of the live allowlist before re-adding.
- Messages are REQUIRED on both pumps and chokes (client + server enforced). Choke receipts carry `payload.twHandle/twId` from the X session; history/testimonial surfaces show `@handle` for logged-in chokes instead of "anon".
- Unit word is **power/POWER only** (2026-08-27) — never render the abbreviation "PWR" anywhere user-facing (components, RSS, OG images, toasts, console docs). Lowercase in degen copy, uppercase in formal/legal contexts. Internal identifiers (`toPower`, `powerStored`, `MIN_SPEND_POWER`) unaffected.
- **Shorthand ban (2026-08-27):** user-facing copy writes **you/your** in full — never "u"/"ur" (components, API error messages, page metadata, SQL seed quotes). Slang lives in voice/rhythm, not dropped vowels. Code identifiers and the `/u/*` pumper-profile route are unaffected and must never be rewritten by tone passes.
- Copy: lowercase degen ("money talks · .lol walks", "prove you have hands"), NO refunds/18+ disclaimers intact on legal pages.
- **Icons, not emoji (2026-08-27) — HARD RULE:** no rendered pictographic emoji anywhere in the app (components, pages, tickers, effects, OG images, embed/Logo SVGs, seed data). Use `lib/icons.ts` (`PROJECT_ICON_KEYS`, `IconToken`, `projectIcon`/`iconForToken`) + `components/IconGlyph.tsx` (`IconGlyph`/`ProjectGlyph`/`TierGlyph`) for all iconography; named `lucide-react` imports elsewhere. ALL rank/podium/rank-number displays use `components/RankBadge.tsx` exactly — never re-invent medals. Satori/OG and standalone-SVG surfaces can't run React lucide: inline SVG paths / data-URIs instead (see `HAND_URI`, logo fallback). DB: `projects.emoji` stores an icon KEY (migration `20260827000001_icon_keys.sql` backfilled); RPC arg keeps the legacy name `p_emoji` ON PURPOSE. Submit API takes `{icon}`. Legacy/garbage values render the neutral `package` glyph at runtime — never raw emoji.
- Light mode = FLAT & SOLID (2026-08-26): zero box/drop shadows app-wide in light — enforced by a `html:not(.dark)` kill switch at the top of `globals.css` (`box-shadow: none !important`, drop-shadow filters stripped, `pump-pulse` animation off). Depth comes from `border-2` solid borders + solid fills, never `shadow-*`/`drop-shadow-*` classes for light. Dark keeps its glows/shadows untouched.
- Viewport scaling: today's sizes are FLOORS — charts/slide furniture grow with vh on bigger screens (`.chart-feed-h`, `.chart-details-h` in globals.css; plain CSS utilities because Tailwind v4 silently drops nested `max()/min()` arbitrary classes). Ranks rows/page scales with viewport height via `usePerPage`.
- Rebrand happened: outdoor.lol → outchoke.lol everywhere (storage keys `outchoke-*`, UA `outchoke.lol-crawler`).
- Commit style: conventional-ish one-liners. Push after commit; user tests on the Vercel URL, so **deploy after meaningful changes** (`vercel --prod --yes`). NOTE: multiple agents share this working tree — re-read files before editing, commit fast, never assume your last read is current. ⚠️ DEPLOY ONLY FROM THIS ROOT DIRECTORY: sibling worktree copies running their own `vercel --prod` ship STALE trees to production (proven 2026-08-27: four prod builds contained no git metadata or current code). If a fresh deployment lacks the latest main commit's content, redeploy here and verify via `vercel alias ls`.
- QA before shipping: `bunx tsc --noEmit`, then a playwright probe for anything visual; clean build (`rm -rf .next`) before deploys when dev was running.
