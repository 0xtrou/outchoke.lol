-- Per-project pump+choke history feed (newest first, paginated).
-- Reads straight from the receipts ledger — votes carry identity payload
-- (handle/donor/dkey), chokes are anonymous by design.

create or replace function public.project_history(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.ts,
      r.payload->>'name' as handle,
      coalesce(nullif(r.payload->>'donor',''), r.payload->>'dkey') as donor,
      r.payload->>'dkey' as dkey,
      r.payload->>'tier' as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents
    from receipts r
    where r.project_id = p_project and r.kind in ('vote', 'choke')
  ),
  total as (select count(*)::int as n from hist)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'kind', kind, 'ts', (extract(epoch from ts)*1000)::bigint,
        'handle', coalesce(handle, ''), 'donor', coalesce(donor, ''),
        'dkey', coalesce(dkey, ''), 'tier', coalesce(tier, ''),
        'amountCents', cents))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
$$;
