# RELAUNCH.md — full-database purge runbook

Wipe ALL runtime data on the remote Supabase ledger (`outchoke-ledger`, ref
`ieculvxotregvwkirbqr`) and boot a fresh sandbox era. Reusable every relaunch.
For normal schema work see `DEPLOYMENT_GUIDE.md`; for how the store hangs
together see `supabase/AGENTS.md`.

## Why this is simple

Every counter, wallet, grant, welcome-claim and identity lives in ONE append
ledger:

- `receipts` is the source of truth (kinds `vote choke view link pump search visit submit pack grant void`).
  Wallet balances = `pack + grant` receipts minus keyed `vote` spends,
  all folded live over `payload.sub`. Purge `receipts` → money state gone.
- Everything else is either transient (choke tables, rate_limits, viewers,
  auth_debug), a projection folded FROM receipts by the 5s pg_cron jobs
  (`project_stats`, `chart_buckets`, `donors`), or an event feed (`events`,
  janitor-pruned anyway).
- No side-channel stores. Nothing else to miss.

## Keep list (never truncate)

| object | reason |
|---|---|
| `prompt_messages` | feeds `GET /api/messages` → required-message pools for pump AND choke. Empty pool = broken modals even though it fails open. |
| functions / indexes / constraints | schema, lives in migrations |
| RLS policies | there are ZERO by design — leave it that way |
| `cron.job` rows | `agg-stats` + `agg-buckets`, rescheduled identical |
| migration history (`supabase_migrations`) | CLI state |
| sequences | do NOT `RESTART IDENTITY`: keeps `receipts.seq` monotonic across eras so new rids never collide with already-indexed `/receipts/:seq` URLs |

## Step 0 — preflight

```bash
# must be this root dir (worktree copies ship stale trees — proven incident)
grep project_id supabase/config.toml   # expect ieculvxotregvwkirbqr
```

Optional blast-radius snapshot (row estimates; log output in the relaunch PR
or paste):

```sql
-- .temp/relaunch_inventory.sql (absolute path when running)
select c.relname as name, coalesce(s.n_live_tup, 0) as est_rows
from pg_class c join pg_namespace n on n.oid = c.relnamespace
left join pg_stat_user_tables s on s.relid = c.oid
where n.nspname = 'public' and c.relkind = 'r' order by c.relname;
```

Reference numbers from 2026-08-27 era-1 purge prep: receipts ~2k, events ~700,
projects 18, donors 21, consent_log 9, auth_debug 12.

## Step 1 — backup (rollback path)

```bash
export SUPABASE_DB_PASSWORD=$(grep SUPABASE_DB_PASSWORD .env.local | cut -d= -f2)
mkdir -p ~/db-backups
supabase db dump --linked --file ~/db-backups/pre_purge_$(date +%Y%m%d-%H%M).sql
ls -la ~/db-backups        # sanity-check real size BEFORE touching anything
```

Rollback = import back into Postgres:
`psql postgresql://postgres:<SUPABASE_DB_PASSWORD>@db.ieculvxotregvwkirbqr.supabase.co:5432/postgres -f <backup.sql>`

## Step 2 — the wipe: ONE atomic transaction

Single `.sql` file, wrapped exactly like this (`supabase db query --linked
--file` + absolute path). One tx = every 5s cron tick takes its advisory lock
and sees either pre- or post-state; `agg_checkpoints` emptying in the same tx
forces a full refold of projections from whatever survives step 3.

```sql
begin;
truncate table public.receipts, public.events, public.projects,
  public.donors, public.project_stats, public.chart_buckets,
  public.agg_checkpoints, public.viewers, public.rate_limits,
  public.choke_challenges, public.choke_proofs, public.choke_cooldowns,
  public.auth_debug, public.consent_log;
commit;
```

No cron unschedule needed. No sequence resets needed.

## Step 3 — reseed

`db push` never applies seed.sql remotely. Absolute path mandatory
(`--file` resolves against project root):

```bash
supabase db query --linked --file /Users/khangtran/Workspace/Cabin/outdoor.lol/supabase/seed.sql
```

Idempotent inserts restore prompt_messages (2000×) AND the day-one board.
Then pick ONE flavor:

- **Flavor A — seeded board** (matches doctrine: day-one board =
  seed rows until `purge_seeds()` fires at real launch). Done here.
- **Flavor B — empty board, lore pool only**: run seed.sql, then
  `select * from public.purge_seeds();`, then **ONE MORE wipe pass
  (step 2 truncate)**. Why the extra pass: `purge_seeds()` removes seed
  projects/receipts/checkpoints but (a) projection rows are upsert-only —
  stale `project_stats` / `donors` rows for deleted projects are never
  deleted by the fold; (b) `events` is untouched; (c) any live view/link
  receipts that landed since the first wipe stay. The final truncate zeroes
  everything while prompt_messages (kept out of every truncate list) survive.
  Verified zero-state: projects 0 / receipts 0 / events 0 / donors 0 /
  prompts 2000.

Re-decide fresh at every relaunch. Sandbox feedback rounds usually want A;
pre-real-launch shakedown usually wants B.

## Step 4 — let cron reconcile

Projections refold themselves within one tick (~5s). Escape hatch if any fold
looks wrong later: `select checkpoint_set('<job>', 0);` then wait a tick.
Manual both-jobs run exists too: `select agg_run();`

## Step 5 — deploy + cache hygiene

```bash
vercel --prod --yes    # from THIS root dir ONLY
```

Board/tickers are SSE-live, but ISR'd surfaces hold stale HTML until this:
receipt pages, `/product/*/details`, sitemap/RSS, OG images. Old
`/receipts/:seq` URLs become honest 404s post-purge — expected on relaunch.
Visitor browsers self-heal FastQuery caches via ≤30s revalidate windows; no
action needed client-side.

## Step 6 — verify

One statement PER FILE (multi-statement files only surface the LAST result
set — known gotcha). All through `supabase db query --linked --file`.

```sql
select 'projects' k, count(*) v from projects union all select 'receipts', count(*) from receipts;
```
Expect: Flavor A = 18 projects-ish (current seed.sql) / Flavor B = 0; receipts ≈ seed baseline rows (A) or 0 (B).

```sql
select count(*) from receipts where payload ? 'sub';                    -- expect 0: no accounts carried over
select count(*) from receipts where kind in ('pack','grant','void');    -- expect 0: money state gone
select count(*) from prompt_messages;                                   -- expect 2000
select count(*) from project_stats;                                     -- ~= projects count once cron ticks
```

HTTP probes: home renders a real slide · `/api/stream` emits · one seeded slug's `/product/*/details` is not 404 · post a throwaway choke end-to-end.

## Caveats (read once, sleep fine)

- **Empty board ≠ seed board (fixed 2026-08-27)**: SSR surfaces used to treat
  `projects.length === 0` as a failed fetch and rendered the static
  `lib/seed.ts` RAW_SEED board — home, ranks, stats, p/[id], /api/projects,
  ranks/stats OG, ogData. A purged DB therefore showed 17 fake projects even
  though the DB was empty (looks like a purge failure; it isn't). The SEED
  fallback now lives ONLY in the fetch-error catch. Post-relaunch, verify
  emptiness via `/api/projects` (expect `"projects":[]`), not by eyeballing
  the homepage HTML.

- **Idempotency indexes reset**: purged unique indexes mean a replayed OLD
  payment webhook COULD mint new power post-wipe. Non-issue in sandbox eras;
  in a real-money era, audit the MoonPay webhook (and remove the retired
  Polar endpoint from the Vercel project) before purging.
- **X sessions survive**: session cookies are stateless HMAC (`lib/session.ts`);
  nothing DB-side to clear. Logged-in testers keep handles.
- **Welcome claim resets**: wiped grant rows mean every account can re-claim
  the 100-PWR signup grant. Intended on relaunch.
- **View/link dedupe windows reset**: hashed-IP dedupe keys lived in receipt
  payloads — view counts start truly fresh.
- **Google-indexed rids die**: accept it, or keep `receipts.seq` high by never
  resetting sequences (step 2 keeps future ids non-colliding).

## Era log

- **Era 2b — 2026-08-27**: switched to Flavor B (empty board, lore pool
  only) — seed.sql → `purge_seeds()` → final truncate pass. Zero-state
  verified. Learned: purge_seeds alone leaves stale projection rows + live
  receipts/events; always finish with one truncate.
- **Era 2 — 2026-08-27**: wiped + Flavor A reseed done. Backup
  `~/db-backups/pre_purge_20260827-2105.sql` (12MB, all 15 tables verified).
  Verified: 17 seed projects / 30 baseline receipts / 0 sub-keyed rows /
  2000 prompts. `pg_dump`+`psql` via `brew install libpq` (no Docker daemon);
  session pooler `postgresql://postgres.<ref>@aws-0-us-east-1.pooler.supabase.com:5432/postgres`.
  Deploy hit Vercel free-tier daily cap — prod kept serving live board (SSE);
  ISR pages refreshed on next deploy.

## Commit discipline

Commit + push a `docs(relaunch):` note (dates + flavor used) or bump this
file if the procedure changed. Logs go in `~/db-backups/` naming, not in git.
