-- Identity display choice: sign-in is required for every action, but PUBLIC
-- display of the X identity (handle/avatar) is opt-in per action — default
-- anon. Internal receipts keep the full identity for moderation; every
-- public surface gates on payload.show.
--
-- Overload-safe: new trailing params carry defaults so already-deployed
-- callers keep resolving until they ship (pattern from _star_ratings).

create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default '', p_msg text default '', p_tw_handle text default '',
  p_tw_id text default '', p_rating int default 0,
  p_tw_avatar text default '', p_show_identity boolean default false
) returns json
language plpgsql volatile set search_path = public as $$
declare v_uuid uuid; v_until timestamptz; v_seq bigint;
  v_msg text; v_handle text; v_tw text; v_rating int; v_avatar text;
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
  -- avatar: hard whitelist to X's profile-image CDN path, capped length
  v_avatar := '';
  if left(coalesce(p_tw_avatar, ''), 44) = 'https://pbs.twimg.com/profile_images/'
     and char_length(p_tw_avatar) <= 300 then
    v_avatar := p_tw_avatar;
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('choke', p_project, p_ip_hash,
    jsonb_build_object('proof', p_proof, 'n', 1, 'msg', v_msg,
      'twHandle', v_handle, 'twId', nullif(v_tw, ''),
      'rating', case when v_rating between 1 and 5 then v_rating end,
      'show', p_show_identity,
      'twAvatar', case when p_show_identity and v_avatar <> '' then v_avatar end))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into events (type, project_id, payload) values ('clicks', p_project,
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,'forClient',p_client_id,
      'msg',v_msg,'rating', v_rating,
      'rid',v_seq,'receiptKind','choke','ts',(extract(epoch from now())*1000)::bigint)
    -- identity rides public events ONLY when the user opted in
    || case when p_show_identity and v_handle is not null then
      jsonb_build_object('twHandle', v_handle,
        'twAvatar', case when v_avatar = '' then null else v_avatar end)
    else '{}'::jsonb end);

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

comment on function public.choke_consume(text, text, text, int, text, text, text, text, int, text, boolean) is
  'Identity display opt-in: p_show_identity gates twHandle/twAvatar on the public event; receipts keep full identity for moderation.';

create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default '',
  p_dkey text default '', p_donor text default '', p_msg text default '',
  p_rating int default 0, p_avatar text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
  v_msg text; v_rating int; v_avatar text;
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
  -- avatar whitelist mirrors choke_consume
  v_avatar := '';
  if left(coalesce(p_avatar, ''), 44) = 'https://pbs.twimg.com/profile_images/'
     and char_length(p_avatar) <= 300 then
    v_avatar := p_avatar;
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
      'dkey', nullif(p_dkey,''), 'donor', nullif(p_donor,''),
      'msg', jsonb_strip_nulls(jsonb_build_object('m', v_msg)) ->> 'm',
      'rating', case when v_rating between 1 and 5 then v_rating end,
      'avatar', case when coalesce(p_name,'') <> '' and v_avatar <> '' then v_avatar end))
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
      'rid',v_seq,'receiptKind','vote','ts',v_ms)
    || case when coalesce(p_name,'') <> '' and v_avatar <> '' then
      jsonb_build_object('avatar', v_avatar)
    else '{}'::jsonb end);

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

comment on function public.credit_vote(text, text, bigint, text, text, text, text, text, text, text, int, text) is
  'Adds optional p_avatar (pbs.twimg.com whitelist) stored/shown only alongside a display name — anon pumps carry no identity.';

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
    'avatar', coalesce(r.payload ->> 'avatar', ''),
    'msg', coalesce(r.payload ->> 'msg', ''),
    'twHandle', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twHandle', '') else '' end,
    'twAvatar', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twAvatar', '') else '' end
  )
  from receipts r
  where r.seq = p_rid
    and r.kind = (
      case when lower(coalesce(p_kind, '')) = 'pump' then 'vote' else lower(coalesce(p_kind, '')) end
    )
    and r.kind in ('vote', 'choke');
$$;
