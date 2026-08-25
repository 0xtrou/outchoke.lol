-- Chart inputs derived from receipts: one JSON doc per project, plus a
-- system-wide variant. Real traffic only - seeded baselines excluded so
-- charts show live action, not synthetic history.
-- votes = [{t: epoch_ms, c: amountCents}], taps = [{t: epoch_ms, n: chokes}].

create or replace function public.chart_history(p_project text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'votes', (
      select coalesce(
        json_agg(json_build_object(
          't', (extract(epoch from r.ts)*1000)::bigint,
          'c', (r.payload->>'amountCents')::bigint
        ) order by r.ts),
        '[]'::json)
      from receipts r
      where r.project_id = p_project and r.kind = 'vote'
        and r.payload->>'seed' is null
    ),
    'taps', (
      select coalesce(
        json_agg(json_build_object(
          't', (extract(epoch from r.ts)*1000)::bigint,
          'n', coalesce((r.payload->>'n')::int, 1)
        ) order by r.ts),
        '[]'::json)
      from receipts r
      where r.project_id = p_project and r.kind = 'choke'
        and r.payload->>'seed' is null
    )
  );
$$;

create or replace function public.chart_history_system()
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'votes', (
      select coalesce(
        json_agg(json_build_object(
          't', (extract(epoch from r.ts)*1000)::bigint,
          'c', (r.payload->>'amountCents')::bigint
        ) order by r.ts),
        '[]'::json)
      from receipts r
      where r.kind = 'vote' and r.payload->>'seed' is null
    ),
    'taps', (
      select coalesce(
        json_agg(json_build_object(
          't', (extract(epoch from r.ts)*1000)::bigint,
          'n', coalesce((r.payload->>'n')::int, 1)
        ) order by r.ts),
        '[]'::json)
      from receipts r
      where r.kind = 'choke' and r.payload->>'seed' is null
    )
  );
$$;
