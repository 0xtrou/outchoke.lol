-- Per-project donator leaderboard with server-side pagination.

create or replace function public.project_donors(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with agg as (
    select r.payload->>'dkey' as dkey,
      max(coalesce(nullif(r.payload->>'donor',''), r.payload->>'dkey')) as display,
      coalesce(max(nullif(r.payload->>'name','')), '') as handle,
      sum((r.payload->>'amountCents')::bigint) as cents,
      sum(coalesce((r.payload->>'n')::int, 1)) as votes,
      max(r.payload->>'tier') as tier,
      count(*) as donations,
      max(r.ts) as last_ts
    from receipts r
    where r.kind = 'vote' and r.project_id = p_project
      and coalesce(r.payload->>'dkey', '') <> ''
    group by 1
  ),
  ranked as (
    select row_number() over (order by cents desc, last_ts asc)::bigint as rk,
      a.dkey, a.display, a.handle, a.cents, a.votes, a.tier, a.donations, a.last_ts
    from agg a order by cents desc, last_ts asc
  ),
  total as (select count(*)::int as n from ranked)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rank', rk, 'dkey', dkey, 'display', display, 'handle', handle,
        'totalCents', cents, 'votes', votes, 'tier', tier,
        'donations', donations,
        'lastTs', (extract(epoch from last_ts)*1000)::bigint))
      from (
        select * from ranked
        order by rk asc
        limit p_per offset (greatest(p_page,1)-1)*p_per
      ) slice
    ), '[]'::json)
  );
$$;
