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
      'ref',p_checkout_id,'donor',nullif(p_donor,''),'rid',v_seq,'receiptKind','vote','ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare v_uuid uuid; v_until timestamptz; v_seq bigint;
begin
  delete from choke_proofs
  where proof = p_proof::uuid and expires_at > now()
  returning proof into v_uuid;
  if v_uuid is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into choke_cooldowns (ip_hash, until)
  values (p_ip_hash, now() + make_interval(secs => p_cooldown_sec))
  on conflict (ip_hash) do nothing
  returning until into v_until;
  if v_until is null then
    select until into v_until from choke_cooldowns where ip_hash = p_ip_hash;
    return json_build_object('ok', false, 'code', 'tired',
      'retryAfter', greatest(1, ceil(extract(epoch from (v_until - now())))::int));
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('choke', p_project, p_ip_hash, jsonb_build_object('proof', p_proof, 'n', 1))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into events (type, project_id, payload) values ('clicks', p_project,
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,'forClient',p_client_id,
      'rid',v_seq,'receiptKind','choke','ts',(extract(epoch from now())*1000)::bigint));

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

create or replace function public.project_history(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.ts,
      r.payload->>'name' as handle,
      coalesce(nullif(r.payload->>'donor',''), r.payload->>'dkey') as donor,
      r.payload->>'dkey' as dkey,
      r.payload->>'tier' as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents
    from receipts r
    where r.project_id = p_project and r.kind in ('vote', 'choke')
  ),
  total as (select count(*)::int as n from hist)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rid', seq, 'kind', kind, 'ts', (extract(epoch from ts)*1000)::bigint,
        'handle', coalesce(handle, ''), 'donor', coalesce(donor, ''),
        'dkey', coalesce(dkey, ''), 'tier', coalesce(tier, ''),
        'amountCents', cents))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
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
        'rid', r.seq, 'projectId', r.project_id, 'amountCents', (r.payload->>'amountCents')::bigint,
        'tier', r.payload->>'tier', 'name', coalesce(r.payload->>'name',''),
        'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
      from receipts r
      where r.kind='vote' and r.payload->>'dkey' = p_key), '[]'::json)
  );
$$;

create or replace function public.credit_lookup(p_checkout_id text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'rid', r.seq,
    'projectId', r.project_id,
    'tier', r.payload->>'tier',
    'amountCents', (r.payload->>'amountCents')::bigint,
    'name', coalesce(r.payload->>'name',''),
    'ts', (extract(epoch from r.ts)*1000)::bigint
  )
  from receipts r
  where r.kind = 'vote' and r.payload->>'id' = p_checkout_id;
$$;

drop function if exists public.board_v3(int);

create or replace function public.board_v3(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, searches bigint, ref_cents bigint,
  engagement_score bigint,
  rank bigint,
  ld_donor text, ld_handle text, ld_amount_cents bigint, ld_tier text, ld_ts bigint,
  ld_rid bigint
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
      ld.donor, ld.handle, ld.cents, ld.tier, ld.ts, ld.rid
    from projects p
    left join project_stats s on s.project_id = p.id
    left join lateral (
      select (r.payload->>'donor') as donor, (r.payload->>'name') as handle,
             (r.payload->>'amountCents')::bigint as cents, r.payload->>'tier' as tier,
             (extract(epoch from r.ts)*1000)::bigint as ts, r.seq as rid
      from receipts r
      where r.kind='vote' and r.project_id = p.id
      order by r.seq desc limit 1
    ) ld on true
  )
  select id, name, domain, tagline, emoji, house, is_seed,
    created_epoch, usd, votes, chokes, views, links, pumps, searches, refc, es, rk,
    donor, handle, cents, tier, ts, rid
  from ranked order by rk asc limit p_limit;
$$;

comment on function public.credit_vote(text, text, bigint, text, text, text, text, text, text) is
  'Vote events expose rid as the public append-only receipt id and receiptKind as vote.';
comment on function public.choke_consume(text, text, text, int, text) is
  'Choke clicks events expose rid as the public append-only receipt id and receiptKind as choke.';
comment on function public.project_history(text, int, int) is
  'Project history rows expose rid from receipts.seq without adding a ledger column.';
comment on function public.donor_page(text) is
  'Donor donation rows expose rid from receipts.seq without adding a ledger column.';
comment on function public.credit_lookup(text) is
  'Credit lookup exposes rid from receipts.seq without adding a ledger column.';
comment on function public.board_v3(int) is
  'Board latest-pumper projection exposes ld_rid from the latest vote receipt sequence.';
