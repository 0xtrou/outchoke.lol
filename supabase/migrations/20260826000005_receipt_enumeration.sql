-- SEO enumeration projections feeding /sitemap-index.xml, /sitemaps/receipts/:n
-- and /feed.xml. WHITELIST ONLY: checkout ids, captcha proofs, client ids and
-- ip hashes never leave the ledger (same discipline as receipt_public).
create or replace function public.receipts_public_count()
returns bigint
language sql stable security definer set search_path = public as $$
  select count(*)::bigint from receipts r where r.kind in ('vote', 'choke');
$$;

create or replace function public.receipts_public_page(
  p_before_seq bigint default null,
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
    and (p_before_seq is null or r.seq < p_before_seq)
  order by r.seq desc
  limit greatest(1, least(coalesce(p_limit, 10000), 10000));
$$;

revoke execute on function public.receipts_public_count() from anon, authenticated;
revoke execute on function public.receipts_public_page(bigint, int) from anon, authenticated;

comment on function public.receipts_public_count() is
  'SEO projection: count of publicly pageable pump+choke receipts.';
comment on function public.receipts_public_page(bigint, int) is
  'SEO/RSS projection: whitelist-only receipt rows newest-first, cursor-paginated; private keys excluded.';
