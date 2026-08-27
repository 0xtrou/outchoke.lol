-- PER-PROJECT DAILY RECAP — powers the "recent days" table on /product/[id]/details.
-- Read-time rollup over the receipts ledger for one project: per-UTC-day
-- pumped/choked totals + top receipt row (same disclosure gates as day_digest:
-- message-bearing rows only, identity only when payload.show = true).

create or replace function public.project_day_digest(
  p_project text,
  p_days int default 7
)
returns json
language sql stable security definer set search_path = public as $$
  with win as (
    select r.kind,
      date_trunc('day', r.ts) as day,
      coalesce((r.payload ->> 'amountCents')::bigint, 0) as cents,
      coalesce(r.payload ->> 'msg', '') as msg,
      case when coalesce((r.payload ->> 'show')::boolean, false) then
        nullif(coalesce(nullif(r.payload ->> 'twHandle', ''), r.payload ->> 'name'), '')
      else null end as who_label,
      r.seq as rid
    from receipts r
    where r.project_id = lower(p_project)
      and r.kind in ('vote', 'choke')
      and r.ts >= date_trunc('day', now() at time zone 'utc') - make_interval(days => greatest(p_days, 1))
      and coalesce(r.payload ->> 'msg', '') <> ''
  ),
  days as (
    select day,
      sum(cents) filter (where kind = 'vote') as cents,
      count(*) filter (where kind = 'vote') as pumps,
      count(*) filter (where kind = 'choke') as chokes
    from win group by day
  )
  select json_build_object(
    'days', coalesce((
      select json_agg(json_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'amount', d.cents,
        'pumps', d.pumps,
        'chokes', d.chokes,
        'topMsg', m.msg,
        'topWho', m.who_label,
        'topRid', m.rid
      ) order by d.day desc)
      from days d
      left join lateral (
        select w.msg, w.who_label, w.rid from win w
        where w.day = d.day and w.kind = 'vote' and w.msg <> ''
        order by w.cents desc limit 1
      ) m on true
    ), '[]'::json)
  );
$$;

comment on function public.project_day_digest(text, int) is
  'read-time per-project daily recap for details page; whitelist projections only';

notify pgrst, 'reload schema';
