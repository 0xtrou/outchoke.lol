-- The aggregator: two independent batch jobs (stats, buckets), each with its
-- OWN checkpoint cursor and advisory lock, scheduled via pg_cron every 5s.
--   additive fold    → apply + checkpoint in ONE transaction (exactly-once)
--   recompute fold   → idempotent full-truth bucket upserts; checkpoint may
--                      trail safely (redo = no-op)
-- Readers touch ONLY projections. Recovery = checkpoint_set(job, 0).

-- ── job: stats ───────────────────────────────────────────────────────────
create or replace function public.agg_stats_job(p_limit bigint default 5000)
returns json
language plpgsql volatile set search_path = public as $$
declare v_cp bigint; v_max bigint;
begin
  if not pg_try_advisory_lock(hashtext('outchoke:stats')) then
    return json_build_object('job','stats','skipped',true,'reason','locked');
  end if;

  begin
    select coalesce(last_seq,0) into v_cp from agg_checkpoints where job='stats';
    select least(coalesce(max(seq),0), v_cp + p_limit) into v_max from receipts;

    if v_max > v_cp then
      -- additive delta + cursor advance in the SAME transaction
      with d as (
        select r.project_id,
          coalesce(sum(case when r.kind='vote' then (r.payload->>'amountCents')::bigint end),0) as usd,
          coalesce(sum(case when r.kind='vote' then coalesce((r.payload->>'n')::int,1) end),0) as votes,
          coalesce(sum(case when r.kind='choke' then coalesce((r.payload->>'n')::int,1) end),0) as chokes,
          coalesce(sum(case when r.kind='view'  then coalesce((r.payload->>'n')::int,1) end),0) as views,
          coalesce(sum(case when r.kind='link'  then coalesce((r.payload->>'n')::int,1) end),0) as links,
          coalesce(sum(case when r.kind='pump'  then coalesce((r.payload->>'n')::int,1) end),0) as pumps
        from receipts r
        where r.seq > v_cp and r.seq <= v_max
        group by r.project_id
      )
      insert into project_stats as ps (project_id, usd_cents, votes, chokes, views, link_clicks, pump_opens, updated_at)
      select project_id, usd, votes, chokes, views, links, pumps, now() from d
      on conflict (project_id) do update set
        usd_cents   = ps.usd_cents   + excluded.usd_cents,
        votes       = ps.votes       + excluded.votes,
        chokes      = ps.chokes      + excluded.chokes,
        views       = ps.views       + excluded.views,
        link_clicks = ps.link_clicks + excluded.link_clicks,
        pump_opens  = ps.pump_opens  + excluded.pump_opens,
        updated_at  = now();

      insert into project_stats as ps (project_id, ref_cents, updated_at)
      select r.payload->>'ref', sum((r.payload->>'amountCents')::bigint), now()
      from receipts r
      where r.seq > v_cp and r.seq <= v_max and r.kind='vote'
        and r.payload->>'ref' is not null and r.payload->>'ref' <> r.project_id
      group by 1
      on conflict (project_id) do update set
        ref_cents = ps.ref_cents + excluded.ref_cents, updated_at = now();

      perform checkpoint_set('stats', v_max);
    end if;
  exception when others then
    perform pg_advisory_unlock(hashtext('outchoke:stats'));
    raise;
  end;

  perform pg_advisory_unlock(hashtext('outchoke:stats'));
  return json_build_object('job','stats','folded_to',v_max);
end;
$$;

-- ── job: buckets ─────────────────────────────────────────────────────────
-- Touched buckets are recomputed FULLY from the ledger (indexed scan,
-- NO seq bound — partial windows must never clobber bucket truth). The
-- upsert is idempotent under any replay, so a crash between data and
-- cursor just redoes identical work.
create or replace function public.agg_buckets_job(p_limit bigint default 5000)
returns json
language plpgsql volatile set search_path = public as $$
declare
  v_cp bigint; v_max bigint; b record;
begin
  if not pg_try_advisory_lock(hashtext('outchoke:buckets')) then
    return json_build_object('job','buckets','skipped',true,'reason','locked');
  end if;

  begin
    select coalesce(last_seq,0) into v_cp from agg_checkpoints where job='buckets';
    select least(coalesce(max(seq),0), v_cp + p_limit) into v_max from receipts;

    if v_max > v_cp then
      create temp table touched on commit drop as
        select b.tf, s.series, r.project_id,
               (extract(epoch from r.ts)::bigint / b.tf) * b.tf as bucket
        from receipts r
        cross join (values (60),(900),(3600),(86400)) as b(tf)
        cross join (values ('usd'),('taps')) as s(series)
        where r.seq > v_cp and r.seq <= v_max
          and ((s.series='usd' and r.kind='vote') or (s.series='taps' and r.kind='choke'))
        group by 1,2,3,4;

      for b in select tf, series, project_id, bucket from touched loop
        insert into chart_buckets (tf, series, project_id, bucket, s, n)
        select b.tf, b.series, b.project_id, b.bucket,
          coalesce(sum(case when b.series='usd' then (r.payload->>'amountCents')::bigint
                            else coalesce((r.payload->>'n')::int,1) end),0),
          count(*)
        from receipts r
        where r.project_id = b.project_id
          and r.kind = case when b.series='usd' then 'vote' else 'choke' end
          and r.payload->>'seed' is null
          and (extract(epoch from r.ts)::bigint / b.tf) * b.tf = b.bucket
        on conflict (tf, series, project_id, bucket) do update set s = excluded.s, n = excluded.n;
      end loop;

      drop table touched;
      perform checkpoint_set('buckets', v_max);
    end if;
  exception when others then
    perform pg_advisory_unlock(hashtext('outchoke:buckets'));
    raise;
  end;

  perform pg_advisory_unlock(hashtext('outchoke:buckets'));
  return json_build_object('job','buckets','folded_to',v_max);
end;
$$;

-- Manual/debug trigger runs both jobs sequentially (each still independently
-- transactional + locked).
create or replace function public.agg_run()
returns json
language sql volatile set search_path = public as $$
  select json_build_object(
    'stats',   (select agg_stats_job()),
    'buckets', (select agg_buckets_job())
  );
$$;

-- ── readers: projections ONLY ────────────────────────────────────────────

create or replace function public.board(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, ref_cents bigint,
  rank bigint
)
language sql stable set search_path = public as $$
  select p.id, p.name, p.domain, p.tagline, p.emoji, p.house, p.is_seed,
    (extract(epoch from p.created_at)*1000)::bigint,
    coalesce(s.usd_cents,0), coalesce(s.votes,0), coalesce(s.chokes,0),
    coalesce(s.views,0), coalesce(s.link_clicks,0), coalesce(s.pump_opens,0),
    coalesce(s.ref_cents,0),
    (row_number() over (order by coalesce(s.usd_cents,0) desc, p.created_at asc))::bigint as rank
  from projects p
  left join project_stats s on s.project_id = p.id
  order by p.created_at asc limit p_limit
$$;

comment on function public.board(int) is
  'Pure projection read - PK joins over a 96-row table. Rank order identical to the legacy aggregate path.';

-- Ordered bucket rows for candle assembly (tiny; closed buckets immutable).
create or replace function public.chart_series(
  p_project text, p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  select b.bucket, b.s, b.n
  from chart_buckets b
  where b.tf = p_tf and b.series = p_series and b.project_id = p_project
    and b.bucket >= p_since_bucket
  order by b.bucket asc
$$;

create or replace function public.chart_series_system(
  p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  select b.bucket, sum(b.s)::bigint, sum(b.n)::bigint
  from chart_buckets b
  where b.tf = p_tf and b.series = p_series and b.bucket >= p_since_bucket
  group by b.bucket
  order by b.bucket asc
$$;
