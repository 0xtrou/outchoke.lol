-- All RPC functions (schema objects). The app calls these over PostgREST
-- with the service key — no SQL driver dependency.
--
-- Aggregation contract: counts are SUM(payload n, default 1) so seeded
-- baselines carry multiplicity through the same path as real events.
-- Rank contract: usd DESC, created_at ASC.

-- ── ledger primitives ────────────────────────────────────────────────────

create or replace function public.insert_receipt(
  p_kind text, p_project text, p_ip_hash text default '', p_payload jsonb default '{}'::jsonb
) returns bigint
language sql volatile set search_path = public as $$
  insert into receipts (kind, project_id, ip_hash, payload)
  values (p_kind, p_project, p_ip_hash, p_payload)
  on conflict do nothing
  returning seq;
$$;

create or replace function public.receipt_batch(
  p_job text, p_limit int default 5000, p_kinds text[] default null
)
returns table (seq bigint, kind text, project_id text, ip_hash text, payload jsonb, ts timestamptz)
language sql stable set search_path = public as $$
  select r.seq, r.kind, r.project_id, r.ip_hash, r.payload, r.ts
  from receipts r
  left join lateral (
    select last_seq from agg_checkpoints where job = p_job
  ) c on true
  where r.seq > coalesce(c.last_seq, 0)
    and (p_kinds is null or r.kind = any(p_kinds))
  order by r.seq
  limit p_limit;
$$;

create or replace function public.checkpoint_set(p_job text, p_seq bigint) returns void
language sql volatile set search_path = public as $$
  insert into agg_checkpoints (job, last_seq)
  values (p_job, p_seq)
  on conflict (job) do update set last_seq = excluded.last_seq, updated_at = now();
$$;

create or replace function public.checkpoint_get(p_job text) returns bigint
language sql stable set search_path = public as $$
  select coalesce((select last_seq from agg_checkpoints where job = p_job), 0);
$$;

create or replace function public.aggregate_stats()
returns table (
  project_id text, usd_cents bigint, votes bigint, chokes bigint,
  views bigint, link_clicks bigint, pump_opens bigint, receipts bigint
)
language sql stable set search_path = public as $$
  select r.project_id,
    coalesce(sum(case when r.kind='vote' then (r.payload->>'amountCents')::bigint end),0),
    coalesce(sum(case when r.kind='vote' then coalesce((r.payload->>'n')::int,1) end),0),
    coalesce(sum(case when r.kind='choke' then coalesce((r.payload->>'n')::int,1) end),0),
    coalesce(sum(case when r.kind='view'  then coalesce((r.payload->>'n')::int,1) end),0),
    coalesce(sum(case when r.kind='link'  then coalesce((r.payload->>'n')::int,1) end),0),
    coalesce(sum(case when r.kind='pump'  then coalesce((r.payload->>'n')::int,1) end),0),
    count(*)
  from receipts r group by r.project_id;
$$;

-- ── board ────────────────────────────────────────────────────────────────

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
  with agg as (
    select r.project_id,
      coalesce(sum(case when r.kind='vote' then (r.payload->>'amountCents')::bigint end),0) as usd,
      coalesce(sum(case when r.kind='vote' then coalesce((r.payload->>'n')::int,1) end),0) as votes,
      coalesce(sum(case when r.kind='choke' then coalesce((r.payload->>'n')::int,1) end),0) as chokes,
      coalesce(sum(case when r.kind='view'  then coalesce((r.payload->>'n')::int,1) end),0) as views,
      coalesce(sum(case when r.kind='link'  then coalesce((r.payload->>'n')::int,1) end),0) as links,
      coalesce(sum(case when r.kind='pump'  then coalesce((r.payload->>'n')::int,1) end),0) as pumps
    from receipts r group by r.project_id
  ),
  refs as (
    select r.payload->>'ref' as ref_id, sum((r.payload->>'amountCents')::bigint) as cents
    from receipts r
    where r.kind='vote' and r.payload->>'ref' is not null and r.payload->>'ref' <> r.project_id
    group by 1
  ),
  ranked as (
    select p.*, a.usd, a.votes, a.chokes, a.views, a.links, a.pumps,
           coalesce(refs.cents,0) as refc,
           (row_number() over (order by coalesce(a.usd,0) desc, p.created_at asc))::bigint as rk
    from projects p
    left join agg a on a.project_id = p.id
    left join refs on refs.ref_id = p.id
    order by p.created_at asc limit p_limit
  )
  select id, name, domain, tagline, emoji, house, is_seed,
    (extract(epoch from created_at)*1000)::bigint as created_epoch,
    usd, votes, chokes, views, links, pumps, refc, rk
  from ranked order by rk asc;
$$;

-- ── money path ───────────────────────────────────────────────────────────

create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
begin
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id))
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
      'amountCents',p_amount_cents,'name',p_name,'forClient',p_client_id,'ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

-- ── interactions ─────────────────────────────────────────────────────────

create or replace function public.record_interaction(
  p_kind text, p_project text, p_ip_hash text default '',
  p_n int default 1, p_dedupe_key text default ''
) returns bigint
language sql volatile set search_path = public as $$
  insert into receipts (kind, project_id, ip_hash, payload)
  values (p_kind, p_project, p_ip_hash,
          case when p_dedupe_key = '' then jsonb_build_object('n', p_n)
               else jsonb_build_object('n', p_n, 'dk', p_dedupe_key) end)
  on conflict do nothing
  returning seq;
$$;

-- ── choke flow ───────────────────────────────────────────────────────────

create or replace function public.choke_new_challenge()
returns json language plpgsql volatile set search_path = public as $$
declare
  a int; b int; mult boolean; ans int; cid uuid; opts int[]; d int;
begin
  delete from choke_challenges where expires_at < now();
  a := 2 + floor(random()*10)::int;
  b := 2 + floor(random()*10)::int;
  mult := random() < 0.3;
  ans := case when mult then a*b else a+b end;
  insert into choke_challenges (answer, expires_at)
  values (ans, now() + interval '120 seconds')
  returning id into cid;
  opts := array[ans];
  while array_length(opts,1) < 4 loop
    d := (1 + floor(random()*6)::int) * (case when random()<0.5 then -1 else 1 end);
    if ans + d >= 0 and not (ans + d = any(opts)) then
      opts := array_append(opts, ans + d);
    end if;
  end loop;
  return json_build_object(
    'challengeId', cid,
    'question', case when mult then concat(a,' × ',b) else concat(a,' + ',b) end,
    'options', (select array_agg(x) from (select unnest(opts) x order by random()) s));
end;
$$;

-- Single-solve guarantee: challenge row is deleted in the same statement
-- that validates it — one solved captcha can never mint two proofs.
create or replace function public.choke_verify_answer(
  p_challenge uuid, p_answer int
) returns text
language plpgsql volatile set search_path = public as $$
declare v_rows int; v_proof text;
begin
  delete from choke_proofs where expires_at < now();
  delete from choke_challenges where id = p_challenge and answer = p_answer and expires_at > now();
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return '';
  end if;
  insert into choke_proofs (expires_at) values (now() + interval '300 seconds')
  returning proof::text into v_proof;
  return v_proof;
end;
$$;

-- Atomic consume: burn proof → cooldown claim → receipt → feed event.
create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int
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
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,
      'ts',(extract(epoch from now())*1000)::bigint));

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

-- ── presence / limits / feed / registry ──────────────────────────────────

create or replace function public.touch_viewer(p_client_id text, p_ttl_sec int default 90)
returns bigint
language sql volatile set search_path = public as $$
  with upsert as (
    insert into viewers (client_id, last_seen)
    values (p_client_id, now())
    on conflict (client_id) do update set last_seen = now()
  ),
  pruned as (delete from viewers where last_seen < now() - make_interval(secs => p_ttl_sec))
  select count(*) from viewers where last_seen > now() - make_interval(secs => p_ttl_sec);
$$;

create or replace function public.rate_limit_check(
  p_scope text, p_ip_hash text, p_max int, p_window_sec int
) returns boolean
language plpgsql volatile set search_path = public as $$
declare v_key text; v_count int;
begin
  v_key := p_scope || ':' || p_ip_hash || ':' ||
           floor(extract(epoch from now()) / p_window_sec)::bigint;
  insert into rate_limits (bucket_key, count, expires_at)
  values (v_key, 1, now() + make_interval(secs => p_window_sec + 1))
  on conflict (bucket_key) do update set count = rate_limits.count + 1
  returning count into v_count;
  if random() < 0.02 then
    delete from rate_limits where expires_at < now();
  end if;
  return v_count <= p_max;
end;
$$;

create or replace function public.read_events(
  p_since bigint default 0, p_limit int default 80
)
returns table (id bigint, type text, project_id text, payload jsonb)
language sql stable set search_path = public as $$
  select e.id, e.type, e.project_id, e.payload
  from events e where e.id > p_since
  order by e.id asc limit p_limit;
$$;

create or replace function public.submit_project(
  p_id text, p_name text, p_domain text, p_tagline text, p_emoji text, p_max int
) returns json
language plpgsql volatile set search_path = public as $$
declare v_total bigint;
begin
  select count(*) into v_total from projects;
  if v_total >= p_max then
    return json_build_object('ok', false, 'error', 'board is full');
  end if;
  insert into projects (id, name, domain, tagline, emoji)
  values (p_id, p_name, p_domain, p_tagline, p_emoji);
  insert into events (type, project_id, payload) values ('submit', p_id,
    jsonb_build_object('type','submit','projectId',p_id,'ts',(extract(epoch from now())*1000)::bigint));
  return json_build_object('ok', true);
end;
$$;

-- ── janitor + launch switch ──────────────────────────────────────────────

create or replace function public.purge_expired()
returns json
language plpgsql volatile set search_path = public as $$
declare v_events bigint;
begin
  delete from events where ts < now() - interval '24 hours';
  get diagnostics v_events = row_count;
  delete from choke_challenges where expires_at < now();
  delete from choke_proofs where expires_at < now();
  delete from choke_cooldowns where until < now();
  delete from rate_limits where expires_at < now();
  delete from viewers where last_seen < now() - interval '10 minutes';
  return json_build_object('events', v_events);
end;
$$;

create or replace function public.purge_seeds()
returns json
language plpgsql volatile set search_path = public as $$
declare v_receipts bigint; v_projects bigint;
begin
  delete from receipts where payload->>'seed' = 'true'
     or project_id in (select id from projects where is_seed);
  get diagnostics v_receipts = row_count;
  delete from projects where is_seed;
  get diagnostics v_projects = row_count;
  delete from agg_checkpoints;
  return json_build_object('receipts', v_receipts, 'projects', v_projects);
end;
$$;
