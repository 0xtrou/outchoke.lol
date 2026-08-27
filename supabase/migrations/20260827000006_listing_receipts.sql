-- LISTING RECEIPTS: submitting a project mints its own receipt kind
-- ('submit') + a ticker-streamable event carrying rid — architecture rule
-- #3, every action mints an SEO surface (/receipts/submit/:rid).
--
-- Identity: submissions REQUIRE an X session server-side (route-enforced).
-- Public display defaults anon → pseudonymous uid (anon#xxxxxx, see
-- 20260827000005) rides payload.uid; the X subject goes in ONLY as
-- payload.twId for internal moderation, never projected anywhere.
--
-- Trailing params keep already-deployed callers resolving.

-- kind allowlist gains 'submit' (same widening pattern as before; mirrors
-- the live allowlist incl. the attribution-era 'visit' kind).
alter table receipts drop constraint if exists receipts_kind_check;
alter table receipts add constraint receipts_kind_check
  check (kind = ANY (ARRAY['vote'::text, 'choke'::text, 'view'::text, 'link'::text, 'pump'::text, 'search'::text, 'visit'::text, 'submit'::text]));

create or replace function public.submit_project(
  p_id text, p_name text, p_domain text, p_tagline text, p_emoji text, p_max int,
  p_uid text default '', p_sub text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare v_total bigint; v_rid bigint;
begin
  select count(*) into v_total from projects;
  if v_total >= p_max then
    return json_build_object('ok', false, 'error', 'board is full');
  end if;

  begin
    insert into projects (id, name, domain, tagline, emoji)
    values (p_id, p_name, p_domain, p_tagline, p_emoji);
  exception when unique_violation then
    return json_build_object('ok', false, 'error', 'already on the board');
  end;

  -- the listing IS the receipt: append-only ledger entry, tagline doubles
  -- as the receipt message so every existing msg surface works untouched
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('submit', p_id, '',
    jsonb_build_object(
      'n', 1,
      'msg', nullif(left(trim(coalesce(p_tagline, '')), 160), ''),
      'name', nullif(left(p_name, 16), ''),
      'uid', case when p_uid ~ '^anon#[0-9a-f]{6}$' then p_uid end,
      'twId', nullif(left(coalesce(p_sub, ''), 32), '')
    ))
  returning seq into v_rid;

  insert into events (type, project_id, payload) values ('submit', p_id,
    jsonb_build_object('type','submit','projectId',p_id,
      'rid',v_rid,'receiptKind','submit',
      'ts',(extract(epoch from now())*1000)::bigint)
    || case when p_uid ~ '^anon#[0-9a-f]{6}$'
       then jsonb_build_object('uid', p_uid) else '{}'::jsonb end);

  return json_build_object('ok', true, 'rid', v_rid);
end;
$$;

comment on function public.submit_project(text, text, text, text, text, int, text, text) is
  'Mints a listing receipt (kind=submit) + rid-bearing ticker event atomically with the project insert; dupes short-circuit before any ledger write.';

-- receipt_public serves the new kind through the same whitelisted gate:
-- identical alias set as the page router; submits resolve identity via the
-- choke cascade (gated handle else uid else anon — handles never stored).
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
    and r.kind in ('vote', 'choke', 'submit');
$$;

comment on function public.receipt_public(text, bigint) is
  'Sanitized single-receipt projection covering vote/choke/submit; private keys excluded.';

-- SEO/RSS/sitemap projection picks listings up too (submit → /receipts/submit/:seq).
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
  where r.kind in ('vote', 'choke', 'submit')
  order by r.seq desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit greatest(1, least(coalesce(p_limit, 10000), 10000));
$$;

revoke execute on function public.receipts_public_page(bigint, int) from anon, authenticated;

comment on function public.receipts_public_page(bigint, int) is
  'SEO/RSS projection across vote/choke/submit with the show-gated who label.';
