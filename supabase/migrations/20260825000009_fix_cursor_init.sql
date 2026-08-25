-- Fix: SELECT INTO with a no-row result assigns NULL — the inline
-- `coalesce(last_seq,0)` never evaluated because zero rows matched.
-- Fresh jobs therefore skipped every fold (35 > NULL is not true).
-- Scalar-coalesce the RESULT instead.

create or replace function public.agg_stats_job(p_limit bigint default 5000)
returns json
language plpgsql volatile set search_path = public as $$
declare v_cp bigint; v_max bigint;
begin
  if not pg_try_advisory_lock(hashtext('outchoke:stats')) then
    return json_build_object('job','stats','skipped',true,'reason','locked');
  end if;

  begin
    select coalesce((select last_seq from agg_checkpoints where job='stats'), 0) into v_cp;
    select coalesce((select max(seq) from receipts), 0) into v_max;
    v_max := least(v_max, v_cp + p_limit);

    if v_max > v_cp then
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
  return json_build_object('job','stats','from',v_cp,'folded_to',v_max);
end;
$$;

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
    select coalesce((select last_seq from agg_checkpoints where job='buckets'), 0) into v_cp;
    select coalesce((select max(seq) from receipts), 0) into v_max;
    v_max := least(v_max, v_cp + p_limit);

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
  return json_build_object('job','buckets','from',v_cp,'folded_to',v_max);
end;
$$;

drop function if exists public.agg_debug();
