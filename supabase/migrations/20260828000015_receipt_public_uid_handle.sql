-- receipt_public: restore uid + surface pump handles.
--
-- 20260828000004_listing_receipts_reapply dropped the 'uid' field that
-- 20260828000002_anon_profiles had added — anon receipt pages lost their
-- profile deep-link. Restored verbatim (uid is anon-only by construction:
-- spend/choke stamp uid exclusively on opted-anon rows).
--
-- twHandle: choke rows gate on payload.show; PUMP rows never carried show —
-- their opt-in marker is the server-stamped name '@handle' (spend_power only
-- writes '@'+session.handle when the user opts in; anon rows ride uid, legacy
-- rows ride masked-email donors, neither matches the shape). Derive the
-- handle from an '@name' when no explicit show/twHandle pair exists so pump
-- receipts link the handle pumper profile like chokes always could.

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
    'uid', coalesce(r.payload ->> 'uid', ''),
    'avatar', case when coalesce(r.payload ->> 'name', '') <> ''
                   then coalesce(r.payload ->> 'avatar', '') else '' end,
    'twHandle', case
                  when coalesce(r.payload ->> 'twHandle', '') <> ''
                       and coalesce((r.payload ->> 'show')::boolean, false)
                    then r.payload ->> 'twHandle'
                  when r.payload ->> 'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                    then ltrim(r.payload ->> 'name', '@')
                  else '' end,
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
  'Sanitized single-receipt projection (vote/choke/submit): uid restored (anon deep-links), pump handles derive from the server-stamped @name opt-in marker. Private keys stay excluded.';

notify pgrst, 'reload schema';
