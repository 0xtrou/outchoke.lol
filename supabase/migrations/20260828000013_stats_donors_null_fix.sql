-- Unstick the stats fold: the donor-delta insert computed display/handle as
-- "latest opted-in name", which is NULL for a donor_key whose whole window is
-- anon — and donors.display/handle are NOT NULL. One anon-only donor in a
-- window kills the ENTIRE additive fold (project_stats + donors + checkpoint),
-- every 5s, forever. Live evidence: cron.job_run_details failing since
-- 2026-08-26 with 'null value in column "display"' on the replay.
--
-- Fix: coalesce the picks to '' at insert, and on conflict only move
-- display/handle forward to a NON-EMPTY name (preserves the opt-in-forward
-- semantics the '' → previously-null split used to provide). Reads already
-- derive the anon label from ''.
--
-- Also ships a one-time donors absolute rebuild (pure projection of
-- kind='vote' dkey receipts — recompute-from-zero, idempotent) to heal the
-- drift from the frozen window, and to fold the corrected (÷10) wallet-vote
-- amounts from 20260828000012.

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

      -- donor delta: totals accumulate; display/handle only move forward to
      -- an OPTED-IN name. All-anon windows insert '' (NOT NULL-safe) and the
      -- conflict path keeps any previously-learned name.
      insert into donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
      select r.payload->>'dkey',
        coalesce((array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1], ''),
        coalesce((array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1], ''),
        sum((r.payload->>'amountCents')::bigint),
        sum(coalesce((r.payload->>'n')::int,1)),
        coalesce((array_agg(r.payload->>'tier' order by r.seq desc))[1], ''),
        max(r.ts), now()
      from receipts r
      where r.seq > v_cp and r.seq <= v_max and r.kind='vote'
        and coalesce(r.payload->>'dkey','') <> ''
      group by 1
      on conflict (donor_key) do update set
        total_cents = dn.total_cents + excluded.total_cents,
        votes       = dn.votes       + excluded.votes,
        display     = coalesce(nullif(excluded.display, ''), dn.display),
        handle      = coalesce(nullif(excluded.handle, ''), dn.handle),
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
  'Incremental receipt→projection fold. 20260828000013: anon-only donor windows no longer abort the fold (NOT NULL-safe display/handle, opt-in-forward kept).';

-- one-time absolute rebuild: donors is a pure deterministic projection of
-- kind='vote' dkey receipts — recompute-from-zero is idempotent, heals the
-- frozen window AND the corrected wallet-vote amounts.
delete from public.donors;
insert into public.donors (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
select r.payload->>'dkey',
  coalesce((array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                  then r.payload->>'name' end order by r.seq desc))[1], ''),
  coalesce((array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                  then r.payload->>'name' end order by r.seq desc))[1], ''),
  sum((r.payload->>'amountCents')::bigint),
  sum(coalesce((r.payload->>'n')::int,1)),
  coalesce((array_agg(r.payload->>'tier' order by r.seq desc))[1], ''),
  max(r.ts), now()
from receipts r
where r.kind='vote'
  and coalesce(r.payload->>'dkey','') <> ''
group by 1;

notify pgrst, 'reload schema';
