-- Interactions (view/link/pump) join the live feed: a successful receipt
-- now also emits a 'metric' event so SSE clients fold totals in realtime
-- instead of waiting for the next snapshot resync. Dedupe hits (conflict)
-- stay silent — no receipt, no event.

create or replace function public.record_interaction(
  p_kind text, p_project text, p_ip_hash text default '',
  p_n int default 1, p_dedupe_key text default ''
) returns bigint
language sql volatile set search_path = public as $$
  with ins as (
    insert into receipts (kind, project_id, ip_hash, payload)
    values (p_kind, p_project, p_ip_hash,
            case when p_dedupe_key = '' then jsonb_build_object('n', p_n)
                 else jsonb_build_object('n', p_n, 'dk', p_dedupe_key) end)
    on conflict do nothing
    returning seq
  ),
  ev as (
    insert into events (type, project_id, payload)
    select 'metric', p_project, jsonb_build_object(
      'type', 'metric',
      'projectId', p_project,
      'metricKind', p_kind,
      'n', p_n,
      'ts', (extract(epoch from now()) * 1000)::bigint)
    from ins
  )
  select seq from ins;
$$;
