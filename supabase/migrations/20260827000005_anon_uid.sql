-- ANON UID MAPPING (public identity pass):
-- Anonymous actions stop rendering the literal "anon" / masked-email blob and
-- instead carry ONE stable pseudonymous tag per account: anon#xxxxxx =
-- "anon#" || sha256(X user sub)[0:6], minted server-side at write time and
-- stored in payload.uid ONLY when the receipt is anonymous (votes: empty
-- name; chokes: show=false). Public receipts keep riding @handle alone.
--
-- Identity render cascade everywhere (single source of truth per row):
--   votes  → name (only ever non-empty when opted in) → uid
--          → 'anon#' || md5(dkey)[0:6] (legacy email-mask-era receipts)
--          → 'anon'
--   chokes → '@'+twHandle when payload.show (hardens project_history /
--            receipts_public_page which previously leaked the ungated
--            moderation handle!) → uid → 'anon'
-- Email-masked donor strings are NEVER returned by any projection again —
-- the ledger keeps them (append-only), reads simply stop exposing them.
--
-- Additive trailing params keep already-deployed callers resolving.

create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default '',
  p_dkey text default '', p_donor text default '', p_msg text default '',
  p_rating int default 0, p_avatar text default '', p_uid text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
  v_msg text; v_rating int; v_avatar text; v_uid text;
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
  -- anon alias: strict format, stored ONLY when this pump rides anon
  v_uid := '';
  if p_uid ~ '^anon#[0-9a-f]{6}$' and coalesce(p_name, '') = '' then
    v_uid := p_uid;
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
      'dkey', nullif(p_dkey,''), 'donor', nullif(p_donor,''),
      'msg', jsonb_strip_nulls(jsonb_build_object('m', v_msg)) ->> 'm',
      'rating', case when v_rating between 1 and 5 then v_rating end,
      'avatar', case when coalesce(p_name,'') <> '' and v_avatar <> '' then v_avatar end,
      'uid', nullif(v_uid,'')))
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
    else '{}'::jsonb end
    || case when v_uid <> '' then jsonb_build_object('uid', v_uid) else '{}'::jsonb end);

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

comment on function public.credit_vote(text, text, bigint, text, text, text, text, text, text, text, int, text, text) is
  'p_uid = pseudonymous anon# tag, accepted only when the pump rides anon (empty name); anonymous pumps stay distinguishable without exposing handle/email.';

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
  'Identity display opt-in gates twHandle/twAvatar AND uid on the public event; receipts keep full identity for moderation, anon chokes carry payload.uid.';

-- ── shared identity cascade ───────────────────────────────────────────────
-- votes: opted-in name wins (literal "anon" doesn't count as an identity —
-- early checkout flows let that through), then the stable anon tag, then a
-- legacy tag derived from dkey (email-mask-era rows), then bare anon.
create or replace function public.receipt_vote_who(payload jsonb)
returns text language sql immutable parallel safe set search_path = public as $$
  select coalesce(
    case when lower(coalesce(nullif(payload->>'name',''), '')) not in ('', 'anon')
         then payload->>'name' end,
    nullif(payload->>'uid', ''),
    case when coalesce(payload->>'dkey', '') <> ''
         then 'anon#' || left(md5(payload->>'dkey'), 6) end,
    'anon'
  )
$$;

-- chokes: gated @handle beats everything; anon renders tag or bare anon.
create or replace function public.receipt_choke_who(payload jsonb)
returns text language sql immutable parallel safe set search_path = public as $$
  select case
    when coalesce((payload->>'show')::boolean, false)
         and coalesce(nullif(payload->>'twHandle',''), '') <> ''
      then '@' || (payload->>'twHandle')
    else coalesce(nullif(payload->>'uid', ''), 'anon')
  end
$$;

revoke execute on function public.receipt_vote_who(jsonb) from anon, authenticated;
revoke execute on function public.receipt_choke_who(jsonb) from anon, authenticated;

-- Per-project pump+choke history feed. WHITELIST ONLY now: rows expose the
-- ready-to-render 'who' label (show-gated) — never the masked-email donor
-- string, the opaque-hex dkey fallback, or an ungated moderation handle.
create or replace function public.project_history(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.ts,
      r.payload->>'dkey' as dkey,
      r.payload->>'tier' as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents,
      r.payload->>'msg' as msg,
      coalesce((r.payload->>'rating')::int, 0) as rating,
      case when r.kind = 'vote'
           then public.receipt_vote_who(r.payload)
           else public.receipt_choke_who(r.payload) end as who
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
        'who', who, 'dkey', coalesce(dkey, ''), 'tier', coalesce(tier, ''),
        'amountCents', cents, 'msg', coalesce(msg, ''), 'rating', rating))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.project_history(text, int, int) is
  'Whitelisted rows: msg, real rating, and the show-gated who label. Raw donor/handle/moderation fields never leave the ledger.';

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
    'who', case when r.kind = 'vote'
                then public.receipt_vote_who(r.payload)
                else public.receipt_choke_who(r.payload) end,
    'dkey', coalesce(r.payload ->> 'dkey', ''),
    'avatar', case when coalesce(r.payload ->> 'name', '') <> ''
                   then coalesce(r.payload ->> 'avatar', '') else '' end,
    'twHandle', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twHandle', '') else '' end,
    'twAvatar', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twAvatar', '') else '' end,
    'msg', coalesce(r.payload ->> 'msg', ''),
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
  'Sanitized single-receipt projection: show-gated identity plus the ready-to-render who label; name/donor/masked emails excluded.';

-- Per-project top pumpers. Aggregate identity follows the same cascade:
-- latest opted-in name across the pumper''s receipts, else their anon tag,
-- else a legacy dkey-derived tag. Bare masks never surface.
create or replace function public.project_donors(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with agg as (
    select r.payload->>'dkey' as dkey,
      sum((r.payload->>'amountCents')::bigint) as cents,
      sum(coalesce((r.payload->>'n')::int, 1)) as votes,
      max(r.payload->>'tier') as tier,
      count(*) as donations,
      max(r.ts) as last_ts,
      coalesce(
        (array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1],
        (array_agg(nullif(r.payload->>'uid','') order by r.seq desc))[1],
        'anon#' || left(md5(r.payload->>'dkey'), 6)
      ) as who
    from receipts r
    where r.kind = 'vote' and r.project_id = p_project
      and coalesce(r.payload->>'dkey', '') <> ''
    group by 1
  ),
  ranked as (
    select row_number() over (order by cents desc, last_ts asc)::bigint as rk,
      a.dkey, a.who, a.cents, a.votes, a.tier, a.donations, a.last_ts
    from agg a order by cents desc, last_ts asc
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
$$;

comment on function public.project_donors(text, int, int) is
  'Rows expose one resolved identity label (who); masked-email displays and hex-key fallbacks are gone.';

-- donor_board/donor_page: identity recomputed live off the ledger via
-- idx_receipts_dkey (the donors projection keeps totals/columns internal).
drop function if exists public.donor_board(int);

create or replace function public.donor_board(p_limit int default 100)
returns table (
  rank bigint, donor_key text, who text,
  total_cents bigint, votes bigint, last_tier text, last_ts bigint
)
language sql stable set search_path = public as $$
  select row_number() over (order by d.total_cents desc, d.last_ts asc)::bigint,
    d.donor_key,
    coalesce(
      (select rn.payload->>'name' from receipts rn
        where rn.kind='vote' and rn.payload->>'dkey' = d.donor_key
          and lower(coalesce(rn.payload->>'name','')) not in ('', 'anon')
        order by rn.seq desc limit 1),
      (select ru.payload->>'uid' from receipts ru
        where ru.kind='vote' and ru.payload->>'dkey' = d.donor_key
          and coalesce(ru.payload->>'uid','') <> ''
        order by ru.seq desc limit 1),
      'anon#' || left(md5(d.donor_key), 6)
    ),
    d.total_cents, d.votes, d.last_tier,
    (extract(epoch from d.last_ts)*1000)::bigint
  from donors d order by d.total_cents desc, d.last_ts asc limit p_limit
$$;

create or replace function public.donor_page(p_key text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'donor', (
      select json_build_object(
        'donorKey', dn.donor_key,
        'who', coalesce(
          (select rn.payload->>'name' from receipts rn
            where rn.kind='vote' and rn.payload->>'dkey' = dn.donor_key
              and lower(coalesce(rn.payload->>'name','')) not in ('', 'anon')
            order by rn.seq desc limit 1),
          (select ru.payload->>'uid' from receipts ru
            where ru.kind='vote' and ru.payload->>'dkey' = dn.donor_key
              and coalesce(ru.payload->>'uid','') <> ''
            order by ru.seq desc limit 1),
          'anon#' || left(md5(dn.donor_key), 6)),
        'totalCents', dn.total_cents, 'votes', dn.votes,
        'lastTier', dn.last_tier,
        'lastTs', (extract(epoch from dn.last_ts)*1000)::bigint)
      from donors dn where dn.donor_key = p_key),
    'donations', coalesce((
      select json_agg(json_build_object(
        'rid', r.seq, 'projectId', r.project_id,
        'amountCents', (r.payload->>'amountCents')::bigint,
        'tier', r.payload->>'tier',
        'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
      from receipts r
      where r.kind='vote' and r.payload->>'dkey' = p_key), '[]'::json)
  );
$$;

comment on function public.donor_board(int) is
  'Ranked pumpers expose one resolved identity label (who); donors.display/email masks stay internal-only.';
comment on function public.donor_page(text) is
  'Pumper profile exposes who + whitelisted donation rows; donation rows carry no identity field at all (the page IS the identity).';

-- SEO/RSS/Sitemap projection: same whitelist contract as receipt_public —
-- ready-to-render who, no raw handle/donor columns.
drop function if exists public.receipts_public_page(bigint, int);

create or replace function public.receipts_public_page(
  p_offset bigint default 0,
  p_limit int default 10000
)
returns table (
  seq bigint,
  kind text,
  project_id text,
  ts bigint,
  tier text,
  amount_cents bigint,
  msg text,
  who text
)
language sql stable security definer set search_path = public as $$
  select r.seq,
         r.kind,
         r.project_id,
         (extract(epoch from r.ts) * 1000)::bigint,
         coalesce(r.payload ->> 'tier', ''),
         coalesce((r.payload ->> 'amountCents')::bigint, 0),
         coalesce(r.payload ->> 'msg', ''),
         case when r.kind = 'vote'
              then public.receipt_vote_who(r.payload)
              else public.receipt_choke_who(r.payload) end
  from receipts r
  where r.kind in ('vote', 'choke')
  order by r.seq desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit greatest(1, least(coalesce(p_limit, 10000), 10000));
$$;

revoke execute on function public.receipts_public_page(bigint, int) from anon, authenticated;

comment on function public.receipts_public_page(bigint, int) is
  'SEO/RSS projection: whitelist-only rows with the show-gated who label; private keys, handles-on-anon-chokes and email masks excluded.';

-- Board strip: ld_donor (masked-email blob) → ld_who (resolved label).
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
  ld_who text, ld_amount_cents bigint, ld_tier text, ld_ts bigint,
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
      ld.who, ld.cents, ld.tier, ld.ts, ld.rid
    from projects p
    left join project_stats s on s.project_id = p.id
    left join lateral (
      select public.receipt_vote_who(r.payload) as who,
             (r.payload->>'amountCents')::bigint as cents, r.payload->>'tier' as tier,
             (extract(epoch from r.ts)*1000)::bigint as ts, r.seq as rid
      from receipts r
      where r.kind='vote' and r.project_id = p.id
      order by r.seq desc limit 1
    ) ld on true
  )
  select id, name, domain, tagline, emoji, house, is_seed,
    created_epoch, usd, votes, chokes, views, links, pumps, searches, refc, es, rk,
    who, cents, tier, ts, rid
  from ranked order by rk asc limit p_limit;
$$;

comment on function public.board_v3(int) is
  'Board latest-pumper strip exposes ld_who (resolved label) from the latest vote receipt.';

-- Stats fold: donors.display must never regress to masked-email blobs —
-- track the latest OPTED-IN name only; blank windows keep the old value.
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

      -- donor delta: totals accumulate; handle/display only move forward to
      -- an OPTED-IN name (uid lives in receipts; reads derive the rest)
      insert into donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts, updated_at)
      select r.payload->>'dkey',
        (array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1],
        (array_agg(case when lower(coalesce(r.payload->>'name','')) not in ('', 'anon')
                        then r.payload->>'name' end order by r.seq desc))[1],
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
        display     = coalesce(excluded.display, dn.display),
        handle      = coalesce(excluded.handle, dn.handle),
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

-- One-time hygiene: purge already-folded masked-email blobs out of the
-- donors projection (projection only — the ledger stays append-only).
update donors set
  display = case when display ~ '\*\*\*@|^anon\s*\(|^anon$' then '' else display end,
  handle  = case when handle  ~ '\*\*\*@|^anon\s*\(|^anon$' then '' else handle  end;
