-- SEARCH→CLICK metric: the client reports a search-result click; the server
-- records receipts kind='search' (record_interaction also fires the SSE
-- 'metric' event, so the feed streams it). Folded into project_stats and
-- surfaced via board_v3 as `searches`. Deliberately NOT part of
-- engagement_score — searches are intent, same class as views.

alter table project_stats add column if not exists searches bigint default 0;

-- return-type change (new `searches` column) requires a hard drop first
drop function if exists public.board_v3(int);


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


create or replace function public.board_v3(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, searches bigint, ref_cents bigint,
  engagement_score bigint,
  rank bigint,
  ld_donor text, ld_handle text, ld_amount_cents bigint, ld_tier text, ld_ts bigint
)
language sql stable set search_path = public as $$
  with ranked as (
    select p.id, p.name, p.domain, p.tagline, p.emoji, p.house, p.is_seed,
      (extract(epoch from p.created_at)*1000)::bigint as created_epoch,
      coalesce(s.usd_cents,0) as usd, coalesce(s.votes,0) as votes,
      coalesce(s.chokes,0) as chokes, coalesce(s.views,0) as views,
      coalesce(s.link_clicks,0) as links, coalesce(s.pump_opens,0) as pumps,
      coalesce(s.searches,0) as searches,
      coalesce(s.ref_cents,0) as refc,
      (coalesce(s.chokes,0)*3 + coalesce(s.views,0)
        + coalesce(s.link_clicks,0) + coalesce(s.pump_opens,0))::bigint as es,
      row_number() over (order by coalesce(s.usd_cents,0) desc,
        coalesce(s.chokes,0)*3 + coalesce(s.views,0)
          + coalesce(s.link_clicks,0) + coalesce(s.pump_opens,0) desc,
        p.created_at asc)::bigint as rk,
      ld.donor, ld.handle, ld.cents, ld.tier, ld.ts
    from projects p
    left join project_stats s on s.project_id = p.id
    left join lateral (
      select (r.payload->>'donor') as donor, (r.payload->>'name') as handle,
             (r.payload->>'amountCents')::bigint as cents, r.payload->>'tier' as tier,
             (extract(epoch from r.ts)*1000)::bigint as ts
      from receipts r
      where r.kind='vote' and r.project_id = p.id
      order by r.seq desc limit 1
    ) ld on true
  )
  select id, name, domain, tagline, emoji, house, is_seed,
    created_epoch, usd, votes, chokes, views, links, pumps, searches, refc, es, rk,
    donor, handle, cents, tier, ts
  from ranked order by rk asc limit p_limit;
$$;
