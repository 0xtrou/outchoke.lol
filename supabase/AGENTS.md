# supabase/AGENTS.md

Supabase Postgres is the **only** durable state for outchoke.lol. There is no
app-side demo mode — the day-one board lives in `seed.sql`, real
traffic lands in the same tables, and `purge_seeds()` is the launch switch.

Project: `outchoke-ledger` (ref `ieculvxotregvwkirbqr`), org `outchoke`,
region `us-east-1`. Linked via `supabase/config.toml`.

## Layout rules (Supabase convention — do not violate)

```
supabase/
  config.toml     CLI config (linked project)
  AGENTS.md       this file
  seed.sql        DATA ONLY — pure inserts, idempotent, runs after migrations
  migrations/     SCHEMA ONLY — tables, indexes, functions, policies
```

- Never put data inserts in a migration; never put DDL in `seed.sql`.
  Functions/RPCs are schema objects → they belong in migrations.
- New schema change = new numbered migration file (`YYYYMMDDHHMMSS_name.sql`),
  never edit an applied migration.
- Secrets live ONLY in repo-root `.env.local` (gitignored) + Vercel env:
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only, NEVER
  `NEXT_PUBLIC_`), `SUPABASE_DB_PASSWORD`.

## Ops

```bash
export SUPABASE_DB_PASSWORD=$(grep SUPABASE_DB_PASSWORD ../.env.local | cut -d= -f2)
supabase db push                        # apply pending migrations
supabase db query --linked --file f.sql # raw SQL against REMOTE
supabase migration list                 # inspect remote history
supabase migration repair --status reverted <version>   # unapply in history only
```

Gotcha: `db execute` does not take `--file`; use `db query --linked --file`.
Gotcha: `db query` without flags targets LOCAL docker (not running here).

## Schema map

| table | role | lifecycle |
|---|---|---|
| `receipts` | append-only ledger, source of truth for every counter | retained forever |
| `agg_checkpoints` | per-job fold watermarks (`stats`,`ticks`,`index`) | resettable |
| `projects` | board registry; rank tiebreak `created_at ASC` | grows via submit RPC |
| `events` | live feed, cursor-consumed (`id > since`) | janitor prunes >24h |
| `viewers` / `rate_limits` / `choke_*` | transient state with TTLs | janitor purges |

Idempotency = unique partial indexes on receipt payloads:

| kind | constraint key |
|---|---|
| vote | `payload->>'id'` (spend nonce; packs carry the moonpay charge id) |
| choke | `payload->>'proof'` |
| pump | `(kind, payload->>'id')` |
| view | `payload->>'dk'` (hashed-IP dedupe window) |

`receipts.seq` is `bigserial` and **gappy by design** (numbers burn on
conflict). Cursor logic uses `seq >` only — never contiguity.

## RPC surface (PostgREST `/rest/v1/rpc/*`, service key)

| fn | notes |
|---|---|
| `credit_vote(project, checkout_id, amount_cents, tier, name?, ref?, client?)` | THE money path: idempotent insert + before/after ranks + vote/overtake events, all one transaction. Duplicate → `{ok:false,duplicate:true}` |
| `choke_new_challenge()` / `choke_verify_answer(id, answer)` / `choke_consume(proof, project, ip_hash, cooldown)` | captcha chain; consume is atomic burn→cooldown→receipt→event |
| `record_interaction(kind, project, ip_hash, n, dedupe_key?)` | views/links/pumps |
| `board(limit)` | ranked board computed live from receipts |
| `read_events(since, limit)` | feed batch for SSE/polling |
| `touch_viewer(client_id, ttl)` → count · `rate_limit_check(scope, ip_hash, max, window)` → bool | infra gates |
| `insert_receipt` / `receipt_batch(job,…)` / `checkpoint_set/get` | aggregator primitives |
| `aggregate_stats()` / `aggregate_delta(a,b)` | folds; counts are SUM(payload n) |
| `purge_expired()` | cron janitor — idempotent |
| `purge_seeds()` | LAUNCH SWITCH: deletes synthetic projects+receipts, resets watermarks |

## Invariants (break these = break money)

1. Money credits ONLY through `credit_vote` (webhook path). The unique index
   on checkout id is the idempotency claim — no other mechanism exists or is
   needed.
2. RLS stays ON with ZERO policies on every table. Service key bypasses RLS;
   anon/authed see nothing. Adding a "handy" policy is a security regression.
3. Checkpoint discipline: overwrite-folds advance the watermark AFTER a
   successful publish; delta-folds advance inside the same transaction as the
   applies. Recovery = `checkpoint_set(job, 0)` + full rebuild.
4. Seeds must stay purgeable: every seeded row flagged (`is_seed` /
   `payload.seed="true"`), no hard references from non-seed rows.

## Hard-won gotchas

- `COMMENT ON x IS '...'` takes ONE literal — string `||` concat is a syntax error.
- Index expressions need double parens: `((payload->>'k'))`.
- `JOIN LATERAL` on an empty subquery behaves as INNER join and drops your
  rows — use `LEFT JOIN LATERAL … COALESCE` for optional cursors.
- Dropping/recreating schema public LOSES Supabase's default privileges —
  re-grant to `anon, authenticated, service_role` (tables/sequences/functions,
  incl. `ALTER DEFAULT PRIVILEGES`) or service_role gets `permission denied`.
- PostgREST caches DDL briefly — a replaced function may serve stale shape
  for seconds right after push.

## Aggregator (pg_cron, 5s)

`agg_stats_job` + `agg_buckets_job` run every 5s inside the DB (scheduled via
`cron.schedule`, see `cron.job`). Each job: own advisory lock, own cursor,
single-transaction apply+checkpoint. `agg_run()` = both sequentially (manual).

- Readers (`board()`, `chart_series*`) touch ONLY projections
  (`project_stats`, `chart_buckets`) — never receipts.
- Candle assembly is TS over bucket rows; ratio walk unchanged.
- Recovery/rebuild: `SELECT checkpoint_set('<job>', 0);` then wait one tick.
- Gotchas burned in: PL/pgSQL SELECT INTO no-row assigns NULL (always
  scalar-coalesce the RESULT); plpgsql variable names collide with SQL table
  aliases; PostgREST schema cache needs `NOTIFY pgrst,'reload schema'` when
  DDL goes through the transaction pooler.
