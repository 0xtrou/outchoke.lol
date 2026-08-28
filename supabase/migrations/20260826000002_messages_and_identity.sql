-- Required messages + Twitter identity on money/choke receipts.
-- Stacks on 20260826000001_receipt_links.sql (rid exposure) — replaces the
-- same functions again with trailing optional params so existing callers
-- (webhook credit path, choke route) keep working unchanged until wired.

-- ---------------------------------------------------------------------------
-- prompt_messages: randomize-button source lists (500 pump + 500 choke in
-- seed.sql). Reference/config data — NOT day-one board seeds, purge_seeds()
-- must never touch it (rows carry no is_seed flags and purge only targets
-- projects/receipts).
-- ---------------------------------------------------------------------------
create table if not exists public.prompt_messages (
  id         bigserial primary key,
  kind       text        not null check (kind in ('pump','choke')),
  text       text        not null,
  created_at timestamptz not null default now()
);

-- case-sensitive unique keeps dedupe simple (seeds are lowercase by contract)
create unique index if not exists prompt_messages_text_key
  on public.prompt_messages ((text));

create index if not exists prompt_messages_kind_idx
  on public.prompt_messages (kind);

alter table public.prompt_messages enable row level security;

comment on table public.prompt_messages is
  'Randomize-button quote pools per action kind; data lives in seed.sql.';

-- ---------------------------------------------------------------------------
-- get_random_prompt: 20 random quotes for one kind. SECURITY DEFINER like
-- sibling RPCs — called through PostgREST with the service key anyway.
-- ---------------------------------------------------------------------------
create or replace function public.get_random_prompt(p_kind text)
returns table (txt text)
language sql stable security definer set search_path = public as $$
  select m.text
  from public.prompt_messages m
  where m.kind = left(lower(coalesce(p_kind, '')), 8)
    and m.kind in ('pump','choke')
  order by random()
  limit 20;
$$;

comment on function public.get_random_prompt(text) is
  'Returns up to 20 random prompt-message strings for pump or choke.';

-- ---------------------------------------------------------------------------
-- credit_vote: identical ledger/event/rank behavior, plus optional required
-- message riding the payment webhook metadata into the receipt payload.
-- ---------------------------------------------------------------------------
create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default '',
  p_dkey text default '', p_donor text default '', p_msg text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
  v_msg text;
begin
  -- sanitize: strip control chars, trim, cap 160, empty -> NULL
  v_msg := nullif(trim(regexp_replace(coalesce(p_msg,''), '[[:cntrl:]]', '', 'g')), '');
  if char_length(v_msg) > 160 then
    v_msg := left(v_msg, 160);
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
      'dkey', nullif(p_dkey,''), 'donor', nullif(p_donor,''),
      'msg', jsonb_strip_nulls(jsonb_build_object('m', v_msg)) ->> 'm'))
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
      'ref',p_checkout_id,'donor',nullif(p_donor,''),'msg',v_msg,
      'rid',v_seq,'receiptKind','vote','ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

comment on function public.credit_vote(text, text, bigint, text, text, text, text, text, text, text) is
  'Adds optional p_msg (sanitized <=160 chars) stored as payload.msg and echoed on the vote event.';

-- ---------------------------------------------------------------------------
-- choke_consume: identical proof-burn/cooldown/receipt behavior, plus
-- optional required message + Twitter identity from the verified session.
-- ---------------------------------------------------------------------------
create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default '',
  p_msg text default '', p_tw_handle text default '', p_tw_id text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare v_uuid uuid; v_until timestamptz; v_seq bigint;
  v_msg text; v_handle text; v_tw text;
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

  -- sanitize msg: control chars out, trim, cap 160, empty -> NULL
  v_msg := nullif(trim(regexp_replace(coalesce(p_msg,''), '[[:cntrl:]]', '', 'g')), '');
  if char_length(v_msg) > 160 then
    v_msg := left(v_msg, 160);
  end if;
  -- handle: strip @ + non-word chars defensively, cap 32
  v_handle := nullif(left(regexp_replace(coalesce(p_tw_handle,''), '[^A-Za-z0-9_]', '', 'g'), 32), '');
  v_tw := coalesce(nullif(trim(coalesce(p_tw_id,'')), ''), '');

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('choke', p_project, p_ip_hash,
    jsonb_build_object('proof', p_proof, 'n', 1, 'msg', v_msg,
      'twHandle', v_handle, 'twId', nullif(v_tw, '')))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into events (type, project_id, payload) values ('clicks', p_project,
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,'forClient',p_client_id,
      'msg',v_msg,'twHandle',v_handle,
      'rid',v_seq,'receiptKind','choke','ts',(extract(epoch from now())*1000)::bigint));

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

comment on function public.choke_consume(text, text, text, int, text, text, text, text) is
  'Adds optional p_msg + Twitter identity (payload.twHandle/twId), sanitized server-side.';
