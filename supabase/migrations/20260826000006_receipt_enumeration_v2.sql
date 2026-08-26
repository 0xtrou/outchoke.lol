-- v2 of the SEO enumeration projection: switch the paginator from a seq
-- cursor to offset/limit so sitemap chunks are stable slices
-- (chunk n == rows [n*10000, (n+1)*10000) of the newest-first ordering).
-- WHITELIST ONLY unchanged: checkout ids, proofs, client ids, ip hashes
-- never leave the ledger.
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
  handle text,
  donor text,
  dkey text
)
language sql stable security definer set search_path = public as $$
  select r.seq,
         r.kind,
         r.project_id,
         (extract(epoch from r.ts) * 1000)::bigint,
         coalesce(r.payload ->> 'tier', ''),
         coalesce((r.payload ->> 'amountCents')::bigint, 0),
         coalesce(r.payload ->> 'msg', ''),
         coalesce(r.payload ->> 'twHandle', ''),
         coalesce(r.payload ->> 'donor', ''),
         coalesce(r.payload ->> 'dkey', '')
  from receipts r
  where r.kind in ('vote', 'choke')
  order by r.seq desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit greatest(1, least(coalesce(p_limit, 10000), 10000));
$$;

revoke execute on function public.receipts_public_count() from anon, authenticated;
revoke execute on function public.receipts_public_page(bigint, int) from anon, authenticated;

comment on function public.receipts_public_page(bigint, int) is
  'SEO/RSS projection: whitelist-only receipt rows newest-first, offset-paginated for sitemap chunks; private keys excluded.';
