-- Public single-receipt lookup for /receipts/:kind/:rid pages.
-- WHITELIST ONLY: checkout id, captcha proof, client id and raw payload
-- never leave the ledger. kind accepts the public 'pump' alias.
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
    'twHandle', coalesce(r.payload ->> 'twHandle', '')
  )
  from receipts r
  where r.seq = p_rid
    and r.kind = (
      case when lower(coalesce(p_kind, '')) = 'pump' then 'vote' else lower(coalesce(p_kind, '')) end
    )
    and r.kind in ('vote', 'choke');
$$;

comment on function public.receipt_public(text, bigint) is
  'Sanitized single-receipt projection for SEO receipt pages; private keys excluded.';
