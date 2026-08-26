-- Auth debug diagnostics retention (oauth failure tracing).
create table if not exists public.auth_debug (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  tag text not null,
  detail text not null
);
create index if not exists idx_auth_debug_ts on public.auth_debug (ts);
alter table public.auth_debug enable row level security;

-- oauth failure diagnostics, purged >30d by janitor
