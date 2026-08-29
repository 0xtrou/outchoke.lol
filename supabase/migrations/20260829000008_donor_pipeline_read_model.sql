-- donor pipeline: agg_stats_job 3-namespace key resolution + RPCs read from donors table
-- Fixes donor identity cascade to use dkey -> uid -> @handle (regex validated)
-- All donor RPCs now read aggregates from the materialized `donors` table
-- donor_page donation HISTORY still reads from receipts (donors only holds aggregates)

-- 1. agg_stats_job: fixed donor delta to use 3-namespace key resolution
CREATE OR REPLACE FUNCTION public.agg_stats_job(p_limit bigint DEFAULT 5000)
 RETURNS json
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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

      -- donor delta: 3-namespace key resolution (dkey -> uid -> @handle)
      -- matches donor_board/donor_page identity cascade.
      -- display/handle only move forward to an opted-in name.
      insert into donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
      select
        coalesce(nullif(r.payload->>'dkey', ''),
                 nullif(r.payload->>'uid', ''),
                 case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                      then r.payload->>'name' end),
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
        and coalesce(nullif(r.payload->>'dkey', ''),
                     nullif(r.payload->>'uid', ''),
                     case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                          then r.payload->>'name' end) is not null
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
$function$;

-- 2. donor_board: reads from donors table instead of live receipts aggregation
CREATE OR REPLACE FUNCTION public.donor_board(p_limit integer DEFAULT 100)
 RETURNS TABLE(rank bigint, donor_key text, who text, total_cents bigint, votes bigint, last_tier text, last_ts bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select row_number() over (order by d.total_cents desc, d.last_ts asc)::bigint as rank,
    d.donor_key,
    coalesce(nullif(d.display, ''), nullif(d.handle, ''),
      case when d.donor_key like 'anon#%' or d.donor_key like '@%' then d.donor_key
           else 'anon#' || left(md5(d.donor_key), 6) end) as who,
    d.total_cents,
    d.votes,
    d.last_tier,
    (extract(epoch from d.last_ts)*1000)::bigint
  from donors d
  order by d.total_cents desc, d.last_ts asc
  limit p_limit
$function$;

-- 3. donor_page: reads donor summary from donors table, donations from receipts
CREATE OR REPLACE FUNCTION public.donor_page(p_key text)
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select json_build_object(
    'donor', (
      select json_build_object(
        'donorKey', d.donor_key,
        'who', coalesce(nullif(d.display, ''), nullif(d.handle, ''),
          case when d.donor_key like 'anon#%' or d.donor_key like '@%' then d.donor_key
               else 'anon#' || left(md5(d.donor_key), 6) end),
        'totalCents', d.total_cents,
        'votes', d.votes,
        'lastTier', d.last_tier,
        'lastTs', (extract(epoch from d.last_ts)*1000)::bigint)
      from donors d where d.donor_key = p_key),
    'donations', coalesce((
      select json_agg(json_build_object(
        'rid', r.seq, 'projectId', r.project_id,
        'amountCents', (r.payload->>'amountCents')::bigint,
        'tier', r.payload->>'tier',
        'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
      from receipts r
      where r.kind = 'vote'
        and coalesce(
              nullif(r.payload->>'dkey', ''),
              nullif(r.payload->>'uid', ''),
              case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                   then r.payload->>'name' end
            ) = p_key), '[]'::json)
  );
$function$;

-- 4. project_donors: reads from donors table for aggregates (per-project donor list)
CREATE OR REPLACE FUNCTION public.project_donors(p_project text, p_page integer DEFAULT 1, p_per integer DEFAULT 10)
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with proj_keys as (
    select distinct
      coalesce(
        nullif(r.payload->>'dkey', ''),
        nullif(r.payload->>'uid', ''),
        case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
             then r.payload->>'name' end
      ) as dkey,
      count(*) as donations
    from receipts r
    where r.kind = 'vote' and r.project_id = p_project
      and coalesce(
        nullif(r.payload->>'dkey', ''),
        nullif(r.payload->>'uid', ''),
        case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
             then r.payload->>'name' end
      ) is not null
    group by 1
  ),
  joined as (
    select
      pk.dkey,
      coalesce(d.total_cents, 0) as cents,
      coalesce(d.votes, 0) as votes,
      d.last_tier as tier,
      pk.donations,
      d.last_ts,
      coalesce(
        nullif(d.display, ''),
        nullif(d.handle, ''),
        case
          when pk.dkey like 'anon#%' or pk.dkey like '@%' then pk.dkey
          else 'anon#' || left(md5(pk.dkey), 6)
        end
      ) as who
    from proj_keys pk
    left join donors d on d.donor_key = pk.dkey
  ),
  ranked as (
    select row_number() over (order by j.cents desc, j.last_ts asc)::bigint as rk,
      j.*
    from joined j
  ),
  total as (select count(*)::int as n from ranked)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rank', rk, 'dkey', dkey, 'who', who,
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
$function$;
