-- Ledger: append-only receipts + per-job aggregator watermarks.
-- Schema only — seed data lives in supabase/seed.sql.

create table if not exists public.receipts (
  seq        bigserial primary key,
  kind       text not null check (kind in ('vote', 'choke', 'view', 'link', 'pump')),
  project_id text not null,
  ip_hash    text not null default '',
  payload    jsonb not null default '{}'::jsonb,
  ts         timestamptz not null default now()
);

comment on table public.receipts is
  'Append-only money+interaction ledger, source of truth for every counter. seq is gappy by design (bigserial burns on conflict) - cursors must use seq > comparisons only.';

create unique index if not exists uniq_vote_checkout
  on public.receipts ((payload->>'id'))
  where kind = 'vote';

create unique index if not exists uniq_choke_proof
  on public.receipts ((payload->>'proof'))
  where kind = 'choke';

create unique index if not exists uniq_pump_checkout
  on public.receipts (kind, (payload->>'id'))
  where kind = 'pump';

create unique index if not exists uniq_inter_dedupe
  on public.receipts ((payload->>'dk'))
  where kind = 'view' and payload->>'dk' is not null;

create index if not exists idx_receipts_fold
  on public.receipts (project_id, seq);

create index if not exists idx_receipts_time
  on public.receipts (project_id, kind, ts);

create table if not exists public.agg_checkpoints (
  job        text primary key,
  last_seq   bigint not null default 0,
  updated_at timestamptz not null default now()
);

comment on table public.agg_checkpoints is
  'Per-job fold watermarks into receipts. Overwrite-folds advance after publish; delta-folds advance in the same transaction as applies. last_seq=0 reset = full deterministic rebuild.';

alter table public.receipts        enable row level security;
alter table public.agg_checkpoints enable row level security;
