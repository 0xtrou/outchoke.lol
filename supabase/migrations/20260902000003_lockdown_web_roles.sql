-- Lockdown: zero web-role surface. The app talks to Postgres ONLY via the
-- service key (lib/supabase.ts) — service_role bypasses RLS and keeps its own
-- grants. anon/authenticated (the roles PostgREST maps the public anon key to)
-- get NOTHING: no table privileges, no sequence privileges, no function
-- execute. House model stays "RLS ON everywhere, ZERO policies" — policies
-- would only re-open paths.

-- 1. close the RLS-off gap (aggregator projection tables)
alter table public.chart_buckets enable row level security;
alter table public.donors      enable row level security;
alter table public.project_stats enable row level security;

-- 2. strip every table + sequence privilege from the web roles
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke create on schema public from anon, authenticated;

-- 3. functions: Postgres grants EXECUTE to PUBLIC by default — kill it and
--    hand execute explicitly to service_role (which lost its inherited grant)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- 4. future objects created by the migrations role (postgres) inherit the
--    same posture — new RPCs no longer need to remember their own revokes
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public grant all    on tables    to service_role;
alter default privileges in schema public grant all    on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
