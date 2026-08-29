# OUTCHOKE.LOL — ARHICTECTURE

Living system map. Read this before extending anything. Pairs with `AGENTS.md` (principles/rules) and `DEPLOYMENT_GUIDE.md` (ops). Everything here was verified against code + live DB 2026-08-27 unless marked otherwise.

```
┌───────────────────────────── BROWSER (one tab) ─────────────────────────────┐
│ MAIN THREAD — UI rendering + display-state mutation ONLY                     │
│   Feed (index-math scroll pager) · ProjectStage tiles · Ticker surfaces      │
│   EffectsLayer (FX lane, rAF-batched) · modals/GiftBar                       │
│                                                                              │
│ COMPUTE FACTORY        lib/compute.ts ──► workers/compute.worker.ts          │
│   one pooled worker     └─ shared registry: lib/compute-jobs.ts              │
│   timeouts + dead-worker     (board:fold | board:snapshot | board:replay |   │
│   cooldown → main-thread      util:hash … SAME code = inline fallback)       │
│   fallback via registry                                                     │
│                                                                              │
│ FASTQUERY PRECACHE      lib/fastquery.ts ─► lib/idb.ts (IndexedDB KV)        │
│   memory → IDB tiers    dirty-map write-back: latest-wins, ONE setMany tx    │
│   cachedFetch/swr/peek    on idle·4s·pagehide; skip-if-unchanged (util:hash) │
└──────────┬───────────────────────┬─────────────────────────┬────────────────┘
     SSE /api/stream        GET /api/projects         GET /api/ohlcv
           │                        │                        │
┌──────────▼────────────────────────▼────────────────────────▼────────────────┐
│ EDGE (Vercel functions, Next App Router)                                     │
│   stream: DB push via LISTEN/NOTIFY (lib/pgbus.ts) — drain read_events       │
│   on wake; fallback poll 900ms/2.5s when bus down [400ms μ-cache,            │
│   single-flight]   ·   projects: ISR10 + 3s μ-cache + single-flight          │
│   ohlcv: 30s instance cache + single-flight   ·   x-deploy-id header         │
└──────────┬──────────────────────────────────────────────────────────────────┘
           ▼
┌──────────────────────── SUPABASE POSTGRES (outchoke-ledger) ─────────────────┐
│ LEDGER receipts (append-only) ──fold──► projections project_stats            │
│   bigserial seq = public rid            chart_buckets (4 TFs × usd|taps)     │
│ events table = realtime fan-out (bigserial id cursor)                        │
│ pg_cron (LIVE, out-of-band): agg_stats_job() + agg_buckets_job() every 5s    │
│ daily vercel cron /api/worker → purge_expired() retention janitor            │
└──────────────────────────────────────────────────────────────────────────────┘
```

## 1. Client runtime budgeting

### Compute factory (worker threads)
- **Rule**: main thread never computes. Every derive is a registry entry in `lib/compute-jobs.ts`, dispatched via `compute.run(kind, payload, { fallback })`.
- One worker lazily spawned per tab (`probe()` on mount). Job timeout default 2500ms → worker killed → 30s cooldown → same-registry fallback runs inline. Workers blocked by CSP degrade speed, never freeze.
- Current jobs:
  - `board:snapshot` — adopt ranked board (identity-preserving re-rank so untouched slides keep object identity → memo skips re-render)
  - `board:fold` — batched live events → new board + stats + ticker copy + banners + chart-tick ids
  - `board:replay` — history seed rows for tickers, counters untouched, id-ring dedupe vs future live emission
  - `util:hash` — FNV change detection for FastQuery writes
- Bridge discipline (`hooks/useBoardEngine.ts`): 200ms event buffer → ONE factory round-trip → ONE React commit; stats/board commits preserve identity when values unchanged; App callbacks dep on `engine.pushEvents` (stable), never the engine object — violating this defeats `ProjectSlide` memo and re-renders ~96 slides per batch.

### FastQuery precache (user gets latest instantly)
- Two tiers: module memory Map → IndexedDB (`outchoke-fastquery/kv`). Envelopes `{k, ts, ver, v}`; bump `ver` to invalidate shape changes.
- Reads: `cachedFetch(key,{ttl,fetcher})` fresh-or-cached-with-background-rebuild; `swr()` emits cache NOW then network; cold miss awaits network once, then it's instant forever.
- Writes are never spammy: enqueue → hash via factory → skip if unchanged → flush as a single `setMany` transaction (idle callback w/ 4s ceiling, forced on hidden/pagehide). Idle board ≈ zero storage ops.
- Consumers today: full board Snapshot (`FQ.snapshotKey`, seeds boots that arrive without SSR data) + OHLCV per `project:metric:tf` (30s TTL mirrors CDN).

### Viewport-first rendering (X.com rule)
- Server pages build a full `Snapshot` (`store.listProjects()` + `latestEventId()`; see app/page.tsx, app/p/[id]/page.tsx, app/ranks/page.tsx) → `<App initialSnapshot>` → shared registry seeds board synchronously at hydration ⇒ first byte paints the real slide; no spinner path exists when SSR data arrives.
- Scroll paging = pure index math over uniform 100dvh blocks (no per-frame layout reads). Deep-link jump disables snap → waits one painted frame → scrolls → restores snap → exact-position repair pass (content-visibility settling can fling mandatory-snap containers; the repair defeats it).
- Heavy surfaces gated: charts `next/dynamic ssr:false` + active-slide-only mount; Leaderboard lazy chunk; adjacent logos warmed via `new Image()`; dayjs kept off hot loops where possible; formatters hoisted to module scope.
- Realtime fan-in side-channels stay granular: `lib/chartTick.ts` per-project throttled pub/sub (NOT a global counter), ticker store module-level with listener bumps — SSE bursts never re-render the feed tree wholesale.

## 2. Realtime chain (verified end-to-end, PUSH-PRIMARY)

```
receipt written ─┬─ receipts row (atomic)
                 └─ events row ──► AFTER INSERT trigger → pg_notify('outchoke_events', id-hint)
                                        │  (payload hints only — truth re-read via cursor)
        edge lambda: ONE shared LISTEN socket per instance (lib/pgbus.ts)
        notify wakes ALL in-flight streams (~8ms after commit measured)
                                        │
        wake → drain read_events(cursor) immediately (μ-cache shared per instance)
                                        │
        client useLive: id>cursor guard + seen-ring dedupe
                                        │
        engine.pushEvents → 200ms burst buffer → WORKER board:fold
        (re-rank, tiles, ticker copy built off-thread) → ONE React commit
                                        │
        USER SEES IT — commit→app-frame ≈ 0.3s incl. drain+wire
```

**Fallback ladder (safe by construction)**: push bus dead/unconfigured (`DIRECT_PG_URL` unset or pooler unreachable) ⇒ route reverts to timed polling — 900ms hot / 2.5s idle — the exact pre-push behavior; `ensureBus()` retries with exponential backoff each loop tick so recovery is automatic. Listener socket: ONE per lambda instance, waiter list bounded by active streams; secrets never logged (redacted user@host only). Function wall-clock still capped (`maxDuration=60`) — stream hands off to the EventSource retry cycle at ~55s with the cursor intact.

Measured (linked DB → local prod build): trigger→raw-notify **+8ms**, notify→app-frame **~0.3s**. Client-side injected-event full path remains 213ms.

Event writers (all atomic inside their RPC): `spend_power` → `vote` (+ `overtake` on rank climb) · `choke_consume` → `clicks` w/ rid · `record_interaction` → `metric` (dupe-suppressed) · `submit_project` → `submit` w/rid. Wallet ops (`grant_pack_power`, `grant_signup_power`) intentionally write NO events — like the visit beacon, they are account-private ledger rows, not feed content.

## 3. Backend shape (Supabase Postgres)

### Ledger + projections
- `receipts` append-only; `seq bigserial` IS the public rid (`/receipts/:kind/:rid`). Kind allowlist (LIVE-VERIFIED incl. submit/view/search/visit/pump/link): the live `receipts_kind_check` is a SUPERSET of every runtime writer — but the repo's migration files disagree among themselves (see §6 hazards); the DATABASE is the source of truth here, healed out-of-band.
- Projections folded from ledger by pg_cron **(live: jobid 1 `agg_stats_job()`, jobid 2 `agg_buckets_job()`, both `5 seconds`)**: `project_stats` additive delta-fold w/ advisory lock + checkpoint tx; `chart_buckets` full-truth recompute of touched series across tfs 60/900/3600/86400. Repo does NOT contain the `cron.schedule()` DDL — treat live dashboard config as canonical, and never assume a fresh DB replica has them scheduled.
- Reads: `board_v3(p_limit)` (board snapshot incl. lastDonor cascade), `chart_series/_system` via lib/candlestore.ts (30s memo, stale-max 10min, projection-only, fail-open empty), `receipt_public` whitelist projection (checkout ids/proofs/ip_hash NEVER leave), `project_ratings` read-time aggregate, `day_digest` archives, `visit_sources` attribution rollup, prompt pool by ids.

#### Donor materialized read-model
The `donors` table is an aggregated read-model for donor/pumper identity and totals, folded from vote receipts by `agg_stats_job()` (same 5s pg_cron cycle as `project_stats`).

**Data flow:**
```
receipts (append-only, kind=vote)
  │  agg_stats_job() — pg_cron every 5s, checkpoint-based delta fold
  ▼
donors table (donor_key PK, display, handle, total_cents, votes, last_tier, last_ts)
  │
  ├─► donor_board(p_limit) — global leaderboard, reads donors directly (STABLE, no receipt scan)
  ├─► donor_page(p_key) — donor profile: aggregates from donors, donation HISTORY from receipts
  └─► project_donors(p_project, p_page, p_per) — per-project donor list: aggregates from donors, donation count from receipts
```

**3-namespace identity cascade** (unified across all donor RPCs and the fold job):
```
coalesce(
  nullif(payload->>'dkey', ''),   -- 1st: wallet-attached donor key (if present)
  nullif(payload->>'uid', ''),     -- 2nd: session uid fallback
  case when payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$' then payload->>'name' end  -- 3rd: @handle (regex validated)
)
```
- Keys resolve strictly in priority order: dkey wins, then uid, then @handle (only if it matches the `^@[A-Za-z0-9_]{1,15}$` pattern).
- Display/handle names in the `donors` table are forward-only: they update to an opted-in name but never revert to anonymous.
- `donor_page` donation HISTORY still reads from `receipts` (the `donors` table holds aggregates only — total_cents, votes, last_tier, last_ts). The history query applies the same 3-namespace key resolution to match receipt rows to the donor.
- Anonymous donors (no dkey/uid/handle) are excluded from the donors table entirely.

- Receipt-kind allowlist additions (POWER refactor): `pack`, `grant` (+ reserved `void`). Both are account-private: excluded from receipt_public/enumeration/sitemap gates (closed lists), never in events, retention = money-forever.
- Retention janitor: Vercel cron daily 03:00 → `/api/worker` → `purge_expired()`: events >24h, ops tables, auth_debug >30d, consent_log >180d, soft receipt kinds (view/link/search/visit) >90d; money kinds forever. Optional WORKER_SECRET on POST.
- Idempotency keys: uniq payload.id per kind — spend nonces reuse the vote index, packs use their own charge ids, grants dedupe on grantId (`signup` once-per-account forever), choke proof single-use, visit dk `{sid}:{path}:{30min bucket}`. MoonPay retries safe (webhook 500s on dup until unique-index bounce absorbs it).

### Money + choke ingestion gates (order matters, fail-closed)
- POWER is the single currency (1 PWR = 10 stored cents-scale units; display always integer via lib/power.ts). Two rails:
- Top-up rail: `/api/checkout` (RL 10/60s, X session) → createTopupCheckout (size from OUR band config server-side, `additionalJSON` kind=power + session sub stamped server-side) → webhook dual-verify (Bearer shared token + X-Signature HMAC-SHA256 of raw body) → `grant_pack_power(...)` idempotent on MoonPay charge id. Legacy direct-pump webhook path removed; Polar rail deleted 2026-08-28 (account rejected).
- Spend rail: `/api/pump` (RL 30/60s, X session fail-closed, integer-power multiples-of-10 validation, ≥1000 PWR typed confirm word, prompt id resolve, ref validate) → `spend_power(...)`: per-sub pg advisory lock → nonce-dedup insert → folded-balance overdraft abort → vote receipt + vote/overtake events atomically. Client NEVER talks to MoonPay/Supabase directly (CSP connect-src 'self').
- Choke: challenge (TTL 120s) → answer (RL'd) → single-use proof (TTL 300s) → POST with X session (fail-closed HMAC cookie) + non-empty msg → `choke_consume` (proof burn → 30s/IP cooldown claim → receipt → clicks event in ONE tx) → 302 transit to victim.
- Rate limits (lib/ratelimit.ts → `rate_limit_check` fixed windows keyed salted ipHash): notable scopes chokequiz/chokeverify 30·60, beacon 60·60, crawl 40·60 + per-domain 3·60, submit 3/3600, search 120·60, ohlcv 300·60.

### Crawler / external-fetch subsystems
- `/api/crawl` — submit-time metadata scrape (UA `outchoke.lol-crawler/1.0`, HTTPS-only root domain, 5s / 512KB caps, title/og/description extract).
- Submit reachability pre-gate fetches the site (4s abort, any HTTP counts alive).
- `/api/logo/[id]` — favicon chain Google s2 → DDG ip3 → direct favicon.ico → brand SVG (never 404); hits 24h CDN cached, misses 300s.
- `/api/avatar` — X avatar proxy whitelisted to `pbs.twimg.com/profile_images/*`.
- `/r/[id]` outbound 302 stamps utm attribution + records `link` metric (open-redirect guarded, fail-closed).
- Domain boundary everywhere: lib/validate.ts normalize/rootDomain (curated PSL subset) — uniqueness by key shape, no scattered checks.

### Caching matrix (route → posture)
| Surface | Posture |
|---|---|
| `/api/projects` | ISR 10 + 3s instance μ-cache + single-flight; s-maxage=10 swr=30; x-deploy-id |
| `/api/stream`, `/api/events` | no-store (cursor semantics) |
| `/api/ohlcv` | 30s instance cache + single-flight; s-maxage=30 swr=60; stale-on-error |
| logo/avatar success/fallback | 24h CDN / 300s fallback |
| sitemaps/RSS/indexnow key | s-maxage 600–3600 ranges |
| OG image routes | nodejs runtime + `revalidate` 60–300 (edge would freeze them); fail-open glyph card |
| pages | ISR revalidate 15 (home/feed variants), static legal |

## 4. Extension playbook

**Add a compute** → implement pure fn in `lib/compute-jobs.ts` under BOTH worker+fallback paths automatically → add to `ComputeJobs` map → call `compute.run`. Never spawn raw Workers; never derive on main.

**Add a precache consumer** → pick key/ver constant in `FQ`, use `cachedFetch`/`swr`; never hand-roll IDB writes — coalescer owns persistence.

**Add a live surface** → consume `out.*` inside the single `useBoardEngine(onDerived)` callback or subscribe via existing side-channel stores (chartTick, ticker store). Do NOT open another EventSource; feed routes must leave `suspendPrivateTicker(true)` ownership model intact.

**Add a receipt kind** (checklist — each step has bitten once):
1. widen LIVE `receipts_kind_check` first (repo migration may lie — verify with `supabase db query --linked`);
2. writer RPC inserts receipt + rid-bearing event atomically;
3. whitelist projection (`receipt_public`/enumeration gates) — decide SEO enumerability explicitly (vote/choke msg-bearing only today);
4. moderation + RL scope + sanitizer pass on msg fields (control chars + pictograph strip);
5. retention class decision (soft ≤90d vs money forever);
6. UI mapping at the edge (`receiptHref` kind↔URL segment), AGENTS conventions updated.

**Add an RPC/route** → follow the existing pair pattern (lib/store.ts method ↔ app/api route): RL scope first, cache posture declared explicitly (`revalidate` vs force-dynamic+s-maxage — remember Vercel strips s-maxage under force-dynamic), fail-open contract decided BEFORE first deploy.

**Add an archive/read-model** → mirror `day_digest`: server-clean helper module (client-tagged time.tsx imports broke server context once — import from lib/receipts), own OG twin under `components/og/`, sitemap bounds via `first_receipt_day`.

## 5. Verified-live state (2026-08-27)

- `receipts_kind_check` (live): `{vote, choke, view, link, pump, search, visit, submit}` ✓ superset of writers
- pg_cron (live): jobid 1 `agg_stats_job()` 5s, jobid 2 `agg_buckets_job()` 5s
- Push bus: trigger `trg_events_notify` on events live; edge listener via session-pooler `aws-0-us-east-1.pooler.supabase.com:5432` (region from `SUPABASE_REGION`, url override `DIRECT_PG_URL`). Client realtime full path 213ms; server tail commit→frame ~0.3s.
- ⚠️ `20260827000017_events_notify.sql` was applied to the live DB ad-hoc (`db query`) because two unrelated local-only migrations share earlier timestamps and a blanket push would have run someone else's pending file. The file is idempotent (create-or-replace + drop-if-exists); the next clean `db push` that picks it up is a safe no-op re-apply.

## 6. Known hazards (do not re-trip)

- **Migration ordering traps**: lexicographic apply bit us twice — duplicate timestamp prefix `20260827000006_*` exists; `visit_attribution` (…11) re-added `receipts_kind_check` WITHOUT `submit` after listing widened it (healed live out-of-band; repo history misleading). Whole-body RPC rewrites have repeatedly dropped surgical fixes (zombie-slot cooldown predicate, pictograph strip, searches fold) — when touching an upgraded RPC, diff against its fix migrations line-by-line.
- **Donor identity namespace drift**: all donor RPCs and agg_stats_job MUST use the identical 3-namespace cascade (`dkey` → `uid` → `@handle` regex). If one path diverges, donors get split identities (same human, two rows). The canonical expression lives in `agg_stats_job`'s donor delta block and is copy-pasted into `donor_page` and `project_donors` receipt-join clauses.
- **pg_cron DDL lives only in the dashboard**: fresh DB restores will boot with FROZEN projections unless jobs re-scheduled; codify in DEPLOYMENT_GUIDE before any DB migration.
- **README.md §architecture is stale** (claims live-computed board()/no worker) — AGENTS.md + this doc supersede.
- `/api/messages` sets s-maxage under force-dynamic believing CDN caches it while sibling comments document the opposite Vercel behavior — if message deck ever matters at scale, switch to `revalidate`.
- `purge_expired` and `/api/worker` both delete aging auth_debug — harmless duplication, pick one eventually.
