-- restore the 'searches' fold dropped from agg_stats_job by
-- 20260827000005_anon_uid.sql: that rewrite folded usd/votes/chokes/views/
-- links/pumps but not search receipts, while board_v3 still reads
-- project_stats.searches — so the metric froze the day 0005 shipped.
-- Body below is 0005's agg_stats_job verbatim + the search case restored;
-- ends with a one-time absolute true-up (ledger re-sum, idempotent) to heal
-- the gap accumulated while the fold was dead.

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
          coalesce(sum(case when r.kind='pump'  then coalesce((r.payload->>'n')::int,1) end),0) as pumps,
          coalesce(sum(case when r.kind='search' then coalesce((r.payload->>'n')::int,1) end),0) as searches
        from receipts r
        where r.seq > v_cp and r.seq <= v_max
        group by r.project_id
      )
      insert into project_stats as ps (project_id, usd_cents, votes, chokes, views, link_clicks, pump_opens, searches, updated_at)
      select project_id, usd, votes, chokes, views, links, pumps, searches, now() from d
      on conflict (project_id) do update set
        usd_cents   = ps.usd_cents   + excluded.usd_cents,
        votes       = ps.votes       + excluded.votes,
        chokes      = ps.chokes      + excluded.chokes,
        views       = ps.views       + excluded.views,
        link_clicks = ps.link_clicks + excluded.link_clicks,
        pump_opens  = ps.pump_opens  + excluded.pump_opens,
        searches    = ps.searches    + excluded.searches,
        updated_at  = now();

      insert into project_stats as ps (project_id, ref_cents, updated_at)
      select r.payload->>'ref', sum((r.payload->>'amountCents')::bigint), now()
      from receipts r
      where r.seq > v_cp and r.seq <= v_max and r.kind='vote'
        and r.payload->>'ref' is not null and r.payload->>'ref' <> r.project_id
      group by 1
      on conflict (project_id) do update set
        ref_cents = ps.ref_cents + excluded.ref_cents, updated_at = now();

      -- donor delta: totals accumulate; handle/display only move forward to
      -- an OPTED-IN name (uid lives in receipts; reads derive the rest)
      insert into donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
      select r.payload->>'dkey',
        (array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1],
        (array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1],
        sum((r.payload->>'amountCents')::bigint),
        sum(coalesce((r.payload->>'n')::int,1)),
        (array_agg(r.payload->>'tier' order by r.seq desc))[1],
        max(r.ts), now()
      from receipts r
      where r.seq > v_cp and r.seq <= v_max and r.kind='vote'
        and coalesce(r.payload->>'dkey','') <> ''
      group by 1
      on conflict (donor_key) do update set
        total_cents = dn.total_cents + excluded.total_cents,
        votes       = dn.votes       + excluded.votes,
        display     = coalesce(excluded.display, dn.display),
        handle      = coalesce(excluded.handle, dn.handle),
        last_tier   = excluded.last_tier,
        last_ts     = excluded.last_ts,
        updated_at  = now();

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

comment on function public.agg_stats_job(bigint) is
  'Incremental receipt→projection fold. 20260827000010 restores the searches case dropped in anon_uid.';

-- one-time heal: set searches to the ABSOLUTE ledger sum per project.
-- Delta-folding can't reconstruct what the dead window missed; a fresh sum
-- over all 'search' receipts is idempotent and overwrites whatever stale
-- value sits in the projection.
update project_stats ps set
  searches = coalesce((
    select sum(coalesce((r.payload->>'n')::int,1))
    from receipts r
    where r.kind='search' and r.project_id = ps.project_id
  ), 0),
  updated_at = now();
