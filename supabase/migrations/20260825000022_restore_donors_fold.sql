-- RESTORE the donors delta fold dropped by 20260825000020_search_metric.sql:
-- that migration rewrote agg_stats_job wholesale (adding `searches`) and
-- silently lost the donor-delta block from _16_donors.sql. The donors
-- projection froze at the pre-_20 cursor (receipt ~238) while stats kept
-- folding — pumper ranks went stale.
--
-- 1) agg_stats_job: _20's body + the donor delta again (same window/txn =>
--    exactly-once with totals).
-- 2) One-shot rebuild of `donors` from full receipts history to cover the
--    gap the frozen cursor never revisited. Donors is a pure deterministic
--    projection of receipts (kind='vote', dkey<>''), so recompute-from-zero
--    is idempotent and needs no checkpoint surgery.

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

      -- donor delta: display/handle track the LATEST receipt per donor
      insert into donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
      select r.payload->>'dkey',
        (array_agg(r.payload->>'donor' order by r.seq desc))[1],
        coalesce((array_agg(nullif(r.payload->>'name','') order by r.seq desc))[1], ''),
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
        display     = excluded.display,
        handle      = excluded.handle,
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
  return json_build_object('job','stats','folded_to',v_max);
end;
$$;

-- one-shot catch-up: rebuild donors from the full ledger
delete from public.donors;
insert into public.donors (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
select r.payload->>'dkey',
  (array_agg(r.payload->>'donor' order by r.seq desc))[1],
  coalesce((array_agg(nullif(r.payload->>'name','') order by r.seq desc))[1], ''),
  sum((r.payload->>'amountCents')::bigint),
  sum(coalesce((r.payload->>'n')::int,1)),
  (array_agg(r.payload->>'tier' order by r.seq desc))[1],
  max(r.ts), now()
from receipts r
where r.kind='vote'
  and coalesce(r.payload->>'dkey','') <> ''
group by 1;

notify pgrst, 'reload schema';
