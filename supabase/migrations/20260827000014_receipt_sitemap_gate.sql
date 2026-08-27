-- Thin-content guard for the SEO flywheel: sitemap chunks + RSS now list
-- only receipts carrying a user message. Messages are REQUIRED on every
-- new pump/choke, so this filters legacy/unruly rows only; gated-out
-- receipt URLs keep rendering 200 for anyone who already holds the link —
-- they just stop earning fresh discovery.
-- Stable-slice contract preserved: filter inside the same newest-first
-- ordering, so chunk n == rows [n*10000,(n+1)*10000) of the GATED set.

create or replace function public.receipts_public_count()
returns bigint
language sql stable security definer set search_path = public as $$
  select count(*)::bigint
  from receipts r
  where r.kind in ('vote', 'choke')
    and coalesce(r.payload ->> 'msg', '') <> '';
$$;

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
    and coalesce(r.payload ->> 'msg', '') <> ''
  order by r.seq desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit greatest(1, least(coalesce(p_limit, 10000), 10000));
$$;

revoke execute on function public.receipts_public_count() from anon, authenticated;
revoke execute on function public.receipts_public_page(bigint, int) from anon, authenticated;

comment on function public.receipts_public_count() is
  'SEO projection: count of message-bearing pump+choke receipts (thin-content gate).';
comment on function public.receipts_public_page(bigint, int) is
  'SEO/RSS projection: whitelist-only, message-bearing receipts newest-first, offset-paginated; private keys excluded.';
