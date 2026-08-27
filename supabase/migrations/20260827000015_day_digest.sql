-- DATED ARCHIVES — /day/[date] "daily recap" pages. Read-time digest over
-- the ledger for one UTC day: totals, per-project movers, top receipt rows.
-- Security-disciplined like the other public projections (whitelist only,
-- identity gated on payload.show, message-bearing rows only — same gate as
-- the sitemap enumeration).

create or replace function public.day_digest(p_day date)
returns json
language sql stable security definer set search_path = public as $$
  with win as (
    select r.seq, r.kind, r.project_id, r.ts, r.payload,
      coalesce(r.payload ->> 'msg', '') as msg,
      coalesce((r.payload ->> 'amountCents')::bigint, 0) as cents,
      coalesce(r.payload ->> 'tier', '') as tier,
      case when coalesce((r.payload ->> 'show')::boolean, false) then
        nullif(coalesce(nullif(r.payload ->> 'twHandle', ''), r.payload ->> 'name'), '')
      else null end as who_label
    from receipts r
    where r.kind in ('vote', 'choke')
      and r.ts >= p_day::timestamptz
      and r.ts < p_day::timestamptz + interval '1 day'
      and coalesce(r.payload ->> 'msg', '') <> ''
  )
  select json_build_object(
    'totals', (
      select json_build_object(
        'usd', coalesce(sum(cents), 0),
        'pumps', count(*) filter (where kind = 'vote'),
        'chokes', count(*) filter (where kind = 'choke')
      )
      from win
    ),
    'projects', coalesce((
      select json_agg(json_build_object('id', project_id, 'n', n, 'cents', cents) order by cents desc)
      from (
        select project_id, count(*) as n, sum(cents) as cents
        from win group by project_id order by sum(cents) desc limit 20
      ) movers
    ), '[]'::json),
    'rows', coalesce((
      select json_agg(json_build_object(
        'rid', rid, 'kind', kind, 'projectId', project_id, 'ts', ts_ms,
        'who', coalesce(who_label, 'someone'),
        'tier', tier, 'cents', cents, 'msg', msg
      ) order by cents desc, rid desc)
      from (
        select seq as rid, kind, project_id,
          (extract(epoch from ts) * 1000)::bigint as ts_ms,
          who_label, tier, cents, left(msg, 160) as msg
        from win order by cents desc, seq desc limit 50
      ) top
    ), '[]'::json)
  );
$$;

comment on function public.day_digest(date) is
  'One UTC day of money receipts, whitelist-only + show-gated — powers /day/[date] recaps.';

create or replace function public.first_receipt_day()
returns date
language sql stable security definer set search_path = public as $$
  select min(ts)::date from receipts where kind in ('vote', 'choke');
$$;

comment on function public.first_receipt_day() is
  'Earliest UTC date with money receipts — bounds the /day archive sitemap range.';
