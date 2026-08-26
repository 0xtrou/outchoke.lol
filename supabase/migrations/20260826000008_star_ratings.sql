-- Star ratings on money/choke receipts. Rating is REAL user input captured
-- at submit time (1-5); 0/absent = unrated and every surface must treat it
-- as absent — no derived or faked stars anywhere.
--
-- Overload-safe: new trailing params carry defaults, so the previous
-- signatures keep resolving for already-deployed callers until they ship.

create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default '',
  p_dkey text default '', p_donor text default '', p_msg text default '',
  p_rating int default 0
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
  v_msg text; v_rating int;
begin
  -- sanitize: strip control chars, trim, cap 160, empty -> NULL
  v_msg := nullif(trim(regexp_replace(coalesce(p_msg,''), '[[:cntrl:]]', '', 'g')), '');
  if char_length(v_msg) > 160 then
    v_msg := left(v_msg, 160);
  end if;
  -- rating: clamp hard to 1..5; anything else = unrated
  v_rating := coalesce(p_rating, 0);
  if v_rating < 1 or v_rating > 5 then
    v_rating := 0;
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
      'dkey', nullif(p_dkey,''), 'donor', nullif(p_donor,''),
      'msg', jsonb_strip_nulls(jsonb_build_object('m', v_msg)) ->> 'm',
      'rating', case when v_rating between 1 and 5 then v_rating end))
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
      'rating', v_rating,
      'rid',v_seq,'receiptKind','vote','ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

comment on function public.credit_vote(text, text, bigint, text, text, text, text, text, text, text, int) is
  'Adds optional p_rating (clamped 1..5, else unrated) stored as payload.rating and echoed on the vote event.';

create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default '',
  p_msg text default '', p_tw_handle text default '', p_tw_id text default '',
  p_rating int default 0
) returns json
language plpgsql volatile set search_path = public as $$
declare v_uuid uuid; v_until timestamptz; v_seq bigint;
  v_msg text; v_handle text; v_tw text; v_rating int;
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
  -- rating: clamp hard to 1..5; anything else = unrated
  v_rating := coalesce(p_rating, 0);
  if v_rating < 1 or v_rating > 5 then
    v_rating := 0;
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('choke', p_project, p_ip_hash,
    jsonb_build_object('proof', p_proof, 'n', 1, 'msg', v_msg,
      'twHandle', v_handle, 'twId', nullif(v_tw, ''),
      'rating', case when v_rating between 1 and 5 then v_rating end))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into events (type, project_id, payload) values ('clicks', p_project,
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,'forClient',p_client_id,
      'msg',v_msg,'twHandle',v_handle,'rating', v_rating,
      'rid',v_seq,'receiptKind','choke','ts',(extract(epoch from now())*1000)::bigint));

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

comment on function public.choke_consume(text, text, text, int, text, text, text, text, int) is
  'Adds optional p_rating (clamped 1..5, else unrated) stored as payload.rating and echoed on the event.';

-- Projections expose the real rating (0 = unrated).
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
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents,
      r.payload->>'msg' as msg,
      r.payload->>'twHandle' as tw_handle,
      coalesce((r.payload->>'rating')::int, 0) as rating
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
        'amountCents', cents, 'msg', coalesce(msg, ''),
        'twHandle', coalesce(tw_handle, ''), 'rating', rating))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.project_history(text, int, int) is
  'Exposes msg, twHandle and the real user rating (0 = unrated) per row.';

create or replace function public.receipt_public(p_kind text, p_rid bigint)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'rid', r.seq,
    'kind', r.kind,
    'projectId', r.project_id,
    'ts', (extract(epoch from r.ts) * 1000)::bigint,
    'tier', coalesce(r.payload ->> 'tier', ''),
    'amountCents', coalesce((r.payload ->> 'amountCents')::bigint, 0),
    'name', coalesce(r.payload ->> 'name', ''),
    'donor', coalesce(r.payload ->> 'donor', ''),
    'dkey', coalesce(r.payload ->> 'dkey', ''),
    'msg', coalesce(r.payload ->> 'msg', ''),
    'twHandle', coalesce(r.payload ->> 'twHandle', ''),
    'rating', coalesce((r.payload ->> 'rating')::int, 0)
  )
  from receipts r
  where r.seq = p_rid
    and r.kind = (
      case when lower(coalesce(p_kind, '')) = 'pump' then 'vote' else lower(coalesce(p_kind, '')) end
    )
    and r.kind in ('vote', 'choke');
$$;

comment on function public.receipt_public(text, bigint) is
  'Sanitized single-receipt projection incl. real rating (0 = unrated); private keys excluded.';
