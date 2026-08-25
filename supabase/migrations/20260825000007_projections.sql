-- BI projections: aggressive batch folds, zero compute at read time.
-- Crawlers append receipts; agg_run() (pg_cron, 5s) delta-folds new rows
-- into these tables inside single transactions (exactly-once via cursors).
-- Readers touch ONLY these tables.

create table if not exists public.project_stats (
  project_id  text primary key,
  usd_cents   bigint not null default 0,
  votes       bigint not null default 0,
  chokes      bigint not null default 0,
  views       bigint not null default 0,
  link_clicks bigint not null default 0,
  pump_opens  bigint not null default 0,
  ref_cents   bigint not null default 0,
  updated_at  timestamptz not null default now()
);

comment on table public.project_stats is
  'Delta-folded totals per project. Written ONLY by agg_run(); readers never touch receipts.';

create table if not exists public.chart_buckets (
  tf         int not null,              -- seconds: 60 | 900 | 3600 | 86400
  series     text not null,             -- 'usd' (votes) | 'taps' (chokes)
  project_id text not null,
  bucket     bigint not null,           -- epoch seconds floored to tf
  s          bigint not null default 0, -- sum of values (cents or count)
  n          bigint not null default 0, -- event count in bucket
  primary key (tf, series, project_id, bucket)
);

comment on table public.chart_buckets is
  'Per-bucket aggregates folded from receipts. Closed buckets are immutable. Candle assembly reads these tiny rows instead of scanning the ledger.';

create index if not exists idx_chart_buckets_read
  on public.chart_buckets (tf, series, project_id, bucket desc);
