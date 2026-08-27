-- Third time's the charm: anon_uid (20260827000005) redefined choke_consume
-- from a pre-zombie-fix body and lost the conditional upsert again — an
-- EXPIRED choke_cooldowns row then conflicts silently on insert, reads its
-- own stale `until`, and returns 'tired' with retryAfter clamped to
-- greatest(1, negative) = exactly 1s, forever (the cron janitor only purges
-- expired rows about once a minute, so nearly every post-cooldown retry hit
-- the zombie window). Users saw "hands are tired. 1s till the next choke"
-- no matter how long they'd waited.
--
-- Fix = re-apply the 20260827000004 conditional upsert on the LIVE 12-arg
-- body: expired slots refresh (proceed), live slots report the TRUE
-- remaining seconds. Also restores the pictograph strip from
-- 20260827000003 that the same rewrite dropped.
--
-- The four older overloads are dropped outright — they're dead to every
-- caller and keeping them around is what let two consecutive migrations
-- "re-derive" from a stale body.

create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default '', p_msg text default '', p_tw_handle text default '',
  p_tw_id text default '', p_rating int default 0,
  p_tw_avatar text default '', p_show_identity boolean default false,
  p_uid text default ''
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

  -- one-shot lock on the ip slot: fresh insert, or refresh an EXPIRED slot.
  -- a live slot never matches the where-clause -> no returning -> tired,
  -- reporting the true remaining seconds off the still-live row.
  insert into choke_cooldowns (ip_hash, until)
  values (p_ip_hash, now() + make_interval(secs => p_cooldown_sec))
  on conflict (ip_hash) do update
    set until = excluded.until
    where choke_cooldowns.until <= now()
  returning until into v_until;
  if v_until is null then
    select until into v_until from choke_cooldowns where ip_hash = p_ip_hash;
    return json_build_object('ok', false, 'code', 'tired',
      'retryAfter', greatest(1, ceil(extract(epoch from (v_until - now())))::int));
  end if;

  -- sanitize msg: control chars AND pictograph ranges out, trim, cap 160
  v_msg := nullif(trim(regexp_replace(
    regexp_replace(coalesce(p_msg,''), '[[:cntrl:]]', '', 'g'),
    '[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u2B00-\u2BFF]', '', 'g')), '');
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
      'twAvatar', case when p_show_identity and v_avatar <> '' then v_avatar end,
      'uid', case when not p_show_identity and p_uid ~ '^anon#[0-9a-f]{6}$' then p_uid end))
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
    else '{}'::jsonb end
    || case when not p_show_identity and p_uid ~ '^anon#[0-9a-f]{6}$' then
      jsonb_build_object('uid', p_uid) else '{}'::jsonb end);

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;

comment on function public.choke_consume(text, text, text, int, text, text, text, text, int, text, boolean, text) is
  'Expired cooldown slots refresh on conflict (zombie-proof); only live slots tire, reporting true remaining seconds.';

drop function if exists public.choke_consume(text, text, text, integer, text);
drop function if exists public.choke_consume(text, text, text, integer, text, text, text, text);
drop function if exists public.choke_consume(text, text, text, integer, text, text, text, text, integer);
drop function if exists public.choke_consume(text, text, text, integer, text, text, text, text, integer, text, boolean);

notify pgrst, 'reload schema';
