-- DONORS: identity lives ONLY as {sha256(email)[0:24], truncated-email,
-- optional handle}. Raw email is never persisted anywhere.
-- Folded by agg_stats_job (same window/txn as totals => exactly-once).

create table if not exists public.donors (
  donor_key  text primary key,
  display    text not null default '',
  handle     text not null default '',
  total_cents bigint not null default 0,
  votes      bigint not null default 0,
  last_tier  text not null default '',
  last_ts    timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.donors is
  'Per-donor projections. donor_key = sha256(lower(email))[0:24]; raw emails never stored.';

create index if not exists idx_receipts_dkey
  on public.receipts ((payload->>'dkey')) where kind='vote';

-- ── credit_vote v3: donor identity ──────────────────────────────────────
create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default '',
  p_dkey text default '', p_donor text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
begin
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
      'dkey', nullif(p_dkey,''), 'donor', nullif(p_donor,'')))
  on conflict do nothing
  returning seq, ts into v_seq, v_ts;

  if v_seq is null then
    return json_build_object('ok', false, 'duplicate', true);
  end if;

  v_ms := (extract(epoch from v_ts)*1000)::bigint;

  select coalesce(sum((r2.payload->>'amountCents')::bigint),0) into v_before
    from receipts r2 where r2.project_id = p_project and r2.seq <> v_seq;
  v_after := v_before + p_amount_cents;

  select position into r_from from (
    select p.id,
           row_number() over (
             order by coalesce(sum((r.payload->>'amountCents')::bigint) filter (where r.seq <> v_seq),0) desc,
                      p.created_at asc) as position
    from projects p left join receipts r on r.project_id = p.id
    group by p.id, p.created_at
  ) t where t.id = p_project;
  select position into r_to from (
    select p.id,
           row_number() over (
             order by sum((r.payload->>'amountCents')::bigint) desc, p.created_at asc) as position
    from projects p join receipts r on r.project_id = p.id
    group by p.id, p.created_at
  ) t where t.id = p_project;

  insert into events (type, project_id, payload) values ('vote', p_project,
    jsonb_build_object('type','vote','projectId',p_project,'tier',p_tier,
      'amountCents',p_amount_cents,'name',p_name,'forClient',p_client_id,
      'ref',p_checkout_id,'donor',nullif(p_donor,''),'ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

-- ── board v3: presorted + latest-donation lateral ────────────────────────
create or replace function public.board_v3(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, ref_cents bigint,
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
    created_epoch, usd, votes, chokes, views, links, pumps, refc, es, rk,
    donor, handle, cents, tier, ts
  from ranked order by rk asc limit p_limit;
$$;

-- ── donor reads ──────────────────────────────────────────────────────────
create or replace function public.donor_board(p_limit int default 100)
returns table (
  rank bigint, donor_key text, display text, handle text,
  total_cents bigint, votes bigint, last_tier text, last_ts bigint
)
language sql stable set search_path = public as $$
  select row_number() over (order by d.total_cents desc, d.last_ts asc)::bigint,
    d.donor_key, d.display, d.handle, d.total_cents, d.votes, d.last_tier,
    (extract(epoch from d.last_ts)*1000)::bigint
  from donors d order by d.total_cents desc, d.last_ts asc limit p_limit
$$;

create or replace function public.donor_page(p_key text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'donor', (select json_build_object('donorKey', donor_key, 'display', display,
      'handle', handle, 'totalCents', total_cents, 'votes', votes,
      'lastTier', last_tier, 'lastTs', (extract(epoch from last_ts)*1000)::bigint)
      from donors where donor_key = p_key),
    'donations', coalesce((
      select json_agg(json_build_object(
        'projectId', r.project_id, 'amountCents', (r.payload->>'amountCents')::bigint,
        'tier', r.payload->>'tier', 'name', coalesce(r.payload->>'name',''),
        'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
      from receipts r
      where r.kind='vote' and r.payload->>'dkey' = p_key), '[]'::json)
  );
$$;

-- ── stats job v2: donor fold rides the SAME window + transaction ────────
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
  return json_build_object('job','stats','from',v_cp,'folded_to',v_max);
end;
$$;
