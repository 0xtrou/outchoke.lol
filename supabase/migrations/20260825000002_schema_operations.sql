-- Operational tables: board registry, live feed, presence, rate limits,
-- choke captcha state. All server-only (RLS on, zero policies).

create table if not exists public.projects (
  id         text primary key,
  name       text not null,
  domain     text not null,
  tagline    text not null default '',
  emoji      text not null default '🫳',
  house      boolean not null default false,
  is_seed    boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.projects is
  'Durable board registry. Rank tiebreak = created_at ASC. is_seed=true rows are synthetic day-one data; purge_seeds() strips them before launch.';

create index if not exists idx_projects_created on public.projects (created_at);

create table if not exists public.events (
  id         bigserial primary key,
  type       text not null,
  project_id text,
  payload    jsonb not null default '{}'::jsonb,
  ts         timestamptz not null default now()
);

comment on table public.events is
  'Live feed, consumed by cursor (id > since). Janitor prunes entries older than 24h.';

create index if not exists idx_events_cursor on public.events (id desc);

create table if not exists public.viewers (
  client_id text primary key,
  last_seen timestamptz not null default now()
);

create table if not exists public.rate_limits (
  bucket_key text primary key,
  count      int not null default 0,
  expires_at timestamptz not null
);

create table if not exists public.choke_challenges (
  id         uuid primary key default gen_random_uuid(),
  answer     int not null,
  expires_at timestamptz not null
);

create table if not exists public.choke_proofs (
  proof      uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null
);

create table if not exists public.choke_cooldowns (
  ip_hash text primary key,
  until   timestamptz not null
);

alter table public.projects         enable row level security;
alter table public.events           enable row level security;
alter table public.viewers          enable row level security;
alter table public.rate_limits      enable row level security;
alter table public.choke_challenges enable row level security;
alter table public.choke_proofs     enable row level security;
alter table public.choke_cooldowns  enable row level security;
