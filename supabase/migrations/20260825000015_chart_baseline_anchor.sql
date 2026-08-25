-- Chart truth alignment: board totals include the day-one seed baselines
-- (seed.sql wrote them straight into project_stats), but chart_buckets fold
-- receipts only — so cumulative $/choke walks diverged from the displayed
-- price wherever a project had a nonzero baseline.
--
-- Fix: both chart_series RPCs prepend ONE anchor row (bucket = min-1)
-- carrying baseline = project_stats − Σreceipts, clamped ≥ 0. The candle
-- builder's pre-window warmup absorbs it, history starts at the real ratio,
-- and after purge_seeds() the baseline decays to zero on its own.

create or replace function public.chart_series(
  p_project text, p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  with buckets as (
    select b.bucket, b.s, b.n
    from chart_buckets b
    where b.tf = p_tf and b.series = p_series and b.project_id = p_project
      and b.bucket >= p_since_bucket
  ),
  st as (
    select coalesce(usd_cents, 0) usd, coalesce(votes, 0) votes, coalesce(chokes, 0) chokes
    from project_stats where project_id = p_project
  ),
  rc as (
    select
      coalesce(sum(case when kind = 'vote' then (payload->>'amountCents')::bigint end), 0) usd,
      coalesce(sum(case when kind = 'vote' then coalesce((payload->>'n')::int, 1) end), 0) votes,
      coalesce(sum(case when kind = 'choke' then coalesce((payload->>'n')::int, 1) end), 0) chokes
    from receipts where project_id = p_project
  ),
  base as (
    select
      case when p_series = 'usd' then greatest(st.usd - rc.usd, 0) else 0 end as s,
      case when p_series = 'taps'
        then greatest(st.chokes - rc.chokes, 0)
        else greatest(st.votes - rc.votes, 0)
      end as n,
      coalesce((select min(bucket) - 1 from chart_buckets
                where tf = p_tf and series = p_series and project_id = p_project), 0) as bucket
    from st, rc
    where greatest(st.usd - rc.usd, 0)
        + greatest(st.votes - rc.votes, 0)
        + greatest(st.chokes - rc.chokes, 0) > 0
  )
  select * from (
    select bucket, s::bigint as s, n::bigint as n from base
    union all
    select bucket, s::bigint as s, n::bigint as n from buckets
  ) t
  order by t.bucket asc
$$;


create or replace function public.chart_series_system(
  p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  with buckets as (
    select b.bucket, sum(b.s)::bigint as s, sum(b.n)::bigint as n
    from chart_buckets b
    where b.tf = p_tf and b.series = p_series and b.bucket >= p_since_bucket
    group by b.bucket
  ),
  st as (
    select coalesce(sum(usd_cents), 0) usd, coalesce(sum(votes), 0) votes, coalesce(sum(chokes), 0) chokes
    from project_stats
  ),
  rc as (
    select
      coalesce(sum(case when kind = 'vote' then (payload->>'amountCents')::bigint end), 0) usd,
      coalesce(sum(case when kind = 'vote' then coalesce((payload->>'n')::int, 1) end), 0) votes,
      coalesce(sum(case when kind = 'choke' then coalesce((payload->>'n')::int, 1) end), 0) chokes
    from receipts
  ),
  base as (
    select
      case when p_series = 'usd' then greatest(st.usd - rc.usd, 0) else 0 end as s,
      case when p_series = 'taps'
        then greatest(st.chokes - rc.chokes, 0)
        else greatest(st.votes - rc.votes, 0)
      end as n,
      coalesce((select min(bucket) - 1 from chart_buckets
                where tf = p_tf and series = p_series), 0) as bucket
    from st, rc
    where greatest(st.usd - rc.usd, 0)
        + greatest(st.votes - rc.votes, 0)
        + greatest(st.chokes - rc.chokes, 0) > 0
  )
  select * from (
    select bucket, s::bigint as s, n::bigint as n from base
    union all
    select bucket, s::bigint as s, n::bigint as n from buckets
  ) t
  order by t.bucket asc
$$;
