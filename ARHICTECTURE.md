# OUTCHOKE.LOL — ARHICTECTURE

Living system map. Read this before extending anything. Pairs with `AGENTS.md` (principles/rules) and `DEPLOYMENT_GUIDE.md` (ops). Storage and realtime sections were rewritten for the Cloudflare D1 move (2026-12-06); the client sections were verified 2026-08-27.

```
┌───────────────────────────── BROWSER (one tab) ─────────────────────────────┐
│ MAIN THREAD — UI rendering + display-state mutation ONLY                     │
│   Feed (index-math scroll pager) · ProjectStage tiles · Ticker surfaces      │
│   EffectsLayer (FX lane, rAF-batched) · modals/PumpSheet                     │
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
│ VERCEL `outchoke` (Next App Router, iad1; basePath /outchoke)                │
│   stream: polls events by id cursor every 1.5s [400ms μ-cache,               │
│   single-flight] · projects: 3s μ-cache + single-flight · ohlcv: 30s cache   │
│   Vercel cron (vercel.json) → GET /api/worker retention janitor             │
└──────────┬──────────────────────────────────────────────────────────────────┘
           ▼  HTTPS + bearer token → Worker `outchoke-db` (gateway/) → binding DB
┌──────────────────────────── CLOUDFLARE D1 `outchoke` ────────────────────────┐
│ LEDGER receipts (append-only) ──AFTER INSERT triggers──► project_stats       │
│   INTEGER seq = public rid      chart_buckets (4 TFs × usd|taps) · donors    │
│ events table = realtime feed (AUTOINCREMENT id cursor), written by the same  │
│   triggers — a receipt and its projections/event land in ONE statement       │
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

## 2. Realtime chain (D1 cursor polling)

```
receipt INSERT ─┬─ receipts row
  (one statement)└─ AFTER INSERT trigger → events row (vote/overtake | clicks | metric | submit)
                                        │
        /api/stream (one per tab): SELECT … FROM events WHERE id > cursor
        every 1.5s (400ms per-isolate μ-cache shared by streams on the
        same cursor); full page (80) → drain again immediately
                                        │
        ~55s lifetime → stream closes → client reconnects with its cursor
        (hooks/useLive.ts backoff 1s→15s; SiteTickers keeps `since`)
                                        │
        client useLive: id>cursor guard + seen-ring dedupe
                                        │
        engine.pushEvents → 200ms burst buffer → WORKER board:fold → ONE commit
```

**Why polling, not a Durable Object fan-out.** D1 has no LISTEN/NOTIFY, so the old Postgres push bus (`lib/pgbus.ts`) had nothing to port to. A Durable Object hub would need every writer to also notify it (a second write path that can drift from the ledger), plus WebSocket/SSE fan-out code, hibernation and reconnection logic — real complexity for a board with a handful of viewers. Cursor polling reuses the exact contract the client already had (`since` cursor, monotonic ids, dedupe), costs one indexed range read per stream per 1.5s (cheaper still when streams share the μ-cache), and is correct by construction: the event row is written by the same statement as its receipt, so a reader can never see one without the other. Worst-case latency ≈ 1.5s. Revisit with a DO hub only if concurrent viewers grow large enough for the read volume to matter. `/api/events` is the same read as plain JSON (fallback + `?tail=1` history seed).

Event writers (triggers in `migrations/0001_init.sql`): vote receipt → `vote` (+ `overtake` when the project's board rank improves) · choke → `clicks` w/ rid · view/link/pump/search → `metric` (dedupe-suppressed: no receipt, no event) · submit → `submit` w/ rid. Grants (daily claim) and visits write NO events — account-private / quiet ledger rows.

## 3. Backend shape (Cloudflare D1)

Schema: `migrations/` (wrangler D1 migrations; `0001_init.sql` schema + triggers, `0002_prompt_deck.sql` the lore deck the pump/choke flows need). Data functions: `lib/store.ts` (ledger, board, receipts, choke), `lib/db/auth.ts` (OTP codes, accounts, daily claim), `lib/ratelimit.ts`, `lib/candlestore.ts`, `lib/messages.ts`; all go through `lib/db/d1.ts#db()`: the HTTP client over the gateway Worker (`OUTCHOKE_DB_URL` + `OUTCHOKE_DB_TOKEN`), or a D1 binding handed in by the tests. `batch` is one request run by the gateway with `env.DB.batch`, so it stays one transaction. Timestamps are INTEGER epoch ms everywhere.

### Ledger + projections
- `receipts` append-only; `seq INTEGER PRIMARY KEY AUTOINCREMENT` IS the public rid (`/receipts/:rid`), never reused. Kinds (CHECK): vote (spend = pump), grant (daily claim), choke, submit, view, link, pump (pump-open metric), search, visit. Key fields are real columns (`sub`, `dedupe`, `amount`, `tier`, `msg`, `name`, `uid`, `rating`, `show`, `tw_handle`, `ref`, `client`; visit UTM data in `meta` JSON).
- Projections are folded by AFTER INSERT triggers on `receipts`, in the inserting statement: `project_stats` (additive counters), `chart_buckets` (tfs 60/900/3600/86400; `usd` series = stored POWER ÷ 10, `taps` = chokes), `donors`. No background aggregator, no checkpoints, nothing to reschedule after a restore. Deleting soft receipts (janitor) does not touch projections.
- Board ranking lives in ONE view, `board_view`: pumped POWER desc, then engagement score (POWER/10 + chokes×3 + views + links + pump-opens) desc, then oldest first. `store.listProjects()` reads it with the latest pump per project (lastDonor); the vote trigger snapshots the rank before folding (`rank_snap`) to emit `overtake`.
- Reads: `store.*` (board, receipts whitelist projection `toPublic` — nonces/proofs/ip_hash never leave), `chart_buckets` via lib/candlestore.ts (30s memo, stale-max 10min, fail-open empty), ratings/day digests/visit sources computed on read.

#### Donor read-model
`donors` (donor_key PK, display, total_cents, votes, last_tier, last_ts) is folded by the vote trigger. Donor key = the pump's `uid` (anon#xxxxxx, anonymous pumps) or its opted-in `@handle` (`name`). Display only moves forward to an opted-in name. `donorBoard` reads `donors`; `donorPage`/`donorReceipts`/`projectDonors` match receipts with the same key rule (`uid`, else `name` when it is an @handle) — keep the trigger and these queries in sync or the same human splits into two rows.

- Retention janitor: Vercel cron daily 03:00 UTC → `GET /api/worker` (Bearer CRON_SECRET; `POST` with CRON_SECRET or WORKER_SECRET): events >24h, expired challenges/proofs/cooldowns/rate limits, viewers >10min, consent_log >180d, sign-in codes expired >1d, soft receipt kinds (view/link/search/visit) >90d; money kinds forever.
- Idempotency = unique indexes: `(kind, dedupe)` for every kind but grant (spend nonce, choke proof, view/search/visit window key, one submit per project), `(sub, dedupe)` for grants — daily claim id `daily:<YYYY-MM-DD>` in Asia/Ho_Chi_Minh = once per account per day.

### Money + choke ingestion gates (order matters, fail-closed)
- POWER is the single currency (1 PWR = 10 stored cents-scale units; display always integer via lib/power.ts). It is FREE — nothing is sold. Two rails:
- Claim rail: `/api/power/claim` (RL 10/60s, session fail-closed) → `authStore.claimDaily(sub, claimDayKey(), DAILY_CLAIM_POWER)` — unique per (sub, Asia/Ho_Chi_Minh day), no carry-over. Purchase rails are deleted.
- Spend rail: `/api/pump` (RL 30/60s, session fail-closed, integer-power multiples-of-10 validation, ≥1000 PWR typed confirm word, prompt id resolve, ref validate) → `store.spendPower`: ONE D1 batch (transaction): rank before → `INSERT … SELECT … WHERE project exists AND wallet balance >= amount ON CONFLICT DO NOTHING` (overdraft check + debit in one statement; nonce unique index) → rank after → balance. The trigger writes projections + vote/overtake events in the same statement. Client never talks to the database directly (CSP connect-src 'self').
- Choke: challenge (TTL 120s) → answer (RL'd) → single-use proof (TTL 300s) → POST with session (fail-closed HMAC cookie) + non-empty msg → `store.consumeChoke` (proof burn via DELETE … RETURNING → 30s/IP cooldown upsert that only refreshes an expired slot → receipt, whose trigger writes the clicks event) → 302 transit to victim.
- Rate limits (lib/ratelimit.ts: one D1 upsert `count = count + 1 RETURNING count` per fixed window keyed by salted ipHash): notable scopes chokequiz/chokeverify 30·60, beacon 60·60, crawl 40·60 + per-domain 3·60, submit 3/3600, search 120·60, ohlcv 300·60.

### Crawler / external-fetch subsystems
- `/api/crawl` — submit-time metadata scrape (UA `outchoke.lol-crawler/1.0`, HTTPS-only root domain, 5s / 512KB caps, title/og/description extract).
- Submit reachability pre-gate fetches the site (4s abort, any HTTP counts alive).
- `/api/logo/[id]` — favicon chain Google s2 → DDG ip3 → direct favicon.ico → brand SVG (never 404); hits 24h CDN cached, misses 300s.
- `/r/[id]` outbound 302 stamps utm attribution + records `link` metric (open-redirect guarded, fail-closed).
- Domain boundary everywhere: lib/validate.ts normalize/rootDomain (curated PSL subset) — uniqueness by key shape, no scattered checks.

### Caching matrix (route → posture)
| Surface | Posture |
|---|---|
| `/api/projects` | force-dynamic + 3s isolate μ-cache + single-flight; s-maxage=10 swr=30; x-deploy-id |
| `/api/stream`, `/api/events` | no-store (cursor semantics) |
| `/api/ohlcv` | 30s instance cache + single-flight; s-maxage=30 swr=60; stale-on-error |
| logo/avatar success/fallback | 24h CDN / 300s fallback |
| sitemaps/RSS/indexnow key | s-maxage 600–3600 ranges |
| OG image routes | force-dynamic (D1 is per-request only); fail-open glyph card |
| pages | force-dynamic: the database is not reachable during `next build`, so every DB-reading page renders on request |

## 4. Extension playbook

**Add a compute** → implement pure fn in `lib/compute-jobs.ts` under BOTH worker+fallback paths automatically → add to `ComputeJobs` map → call `compute.run`. Never spawn raw Workers; never derive on main.

**Add a precache consumer** → pick key/ver constant in `FQ`, use `cachedFetch`/`swr`; never hand-roll IDB writes — coalescer owns persistence.

**Add a live surface** → consume `out.*` inside the single `useBoardEngine(onDerived)` callback or subscribe via existing side-channel stores (chartTick, ticker store). Do NOT open another EventSource; feed routes must leave `suspendPrivateTicker(true)` ownership model intact.

**Add a receipt kind** (checklist — each step has bitten once):
1. new migration: SQLite can't ALTER a CHECK, so rebuild `receipts` (create new table, copy, drop, rename, recreate indexes + triggers) to widen the kind list;
2. the writer inserts the receipt; add/extend an AFTER INSERT trigger for its projections + rid-bearing event;
3. whitelist projection (`receipt_public`/enumeration gates) — decide SEO enumerability explicitly (vote/choke msg-bearing only today);
4. moderation + RL scope + sanitizer pass on msg fields (control chars + pictograph strip);
5. retention class decision (soft ≤90d vs money forever);
6. UI mapping at the edge (`receiptHref` kind↔URL segment), AGENTS conventions updated.

**Add a data function/route** → follow the existing pair pattern (lib/store.ts method ↔ app/api route): RL scope first, multi-step writes in ONE `db.batch` or a single conditional statement, cache posture declared explicitly, fail-open contract decided BEFORE first deploy. Schema change = new numbered file in `migrations/` (never edit an applied one); `npm run db:migrate:local`, then `npm run deploy` applies it to production.

**Add an archive/read-model** → mirror `store.dayDigest`: server-clean helper module (client-tagged time.tsx imports broke server context once — import from lib/receipts), own OG twin under `components/og/`, sitemap bounds via `store.firstReceiptDay`.

## 5. Production state

- Cloudflare D1 `outchoke` (id in `deploy/production.json`), migrations tracked by wrangler in `d1_migrations`.
- Vercel project `outchoke` (Next basePath `/outchoke`, region `iad1`, next to the D1 primary in ENAM), reached through the solo.engineer rewrite `opensource.solo.engineer/outchoke*` -> `outchoke.vercel.app`. Gateway Worker `outchoke-db` on workers.dev (D1 binding `DB`, secret `OUTCHOKE_DB_TOKEN`). Deployed by `bun run deploy` (scripts/deploy.ts), checked by `bun run deploy check`; see DEPLOYMENT_GUIDE.md.
- Moved from Cloudflare Workers (OpenNext) to Vercel on 2026-12-07; the Worker `outchoke` and its route were deleted, D1 stayed.
- History (Supabase Postgres ledger, pg_cron folds, LISTEN/NOTIFY push bus, the first Vercel setup) ended 2026-12-06; nothing was migrated — the D1 board started empty.

## 6. Known hazards (do not re-trip)

- **Donor identity drift**: the vote trigger's donor key (`uid`, else `@handle` name) must match `donorPage`/`donorReceipts`/`projectDonors`. Change all of them together.
- **Triggers are the fold**: any write to `receipts` outside the triggers' assumptions (e.g. a bulk import) still folds row by row; never write `project_stats`/`chart_buckets`/`donors` directly.
- **SQLite upsert parse rule**: `INSERT … SELECT … ON CONFLICT` needs a WHERE in the SELECT (`WHERE 1`), or the parser reads ON as a join.
- `/api/messages` sets s-maxage under force-dynamic; only Cloudflare's cache rules decide whether that is honoured.
