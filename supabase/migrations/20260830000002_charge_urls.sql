-- Charge URL mapping: stores hel.io pageUrl at charge creation time
-- so the moonpay-link redirect endpoint can resolve it later.

create table if not exists public.charge_urls (
  charge_id text primary key,
  page_url text not null,
  created_at timestamptz not null default now()
);

alter table public.charge_urls enable row level security;

comment on table public.charge_urls is
  'Mapping of hel.io charge IDs to their hosted pageUrl, stored at charge creation for later receipt link resolution.';

-- Server-side RPC wrappers (service_role only)
create or replace function public.store_charge_url(
  p_charge_id text, p_page_url text
) returns void
language sql volatile set search_path = public as $$
  insert into charge_urls (charge_id, page_url)
  values (p_charge_id, p_page_url)
  on conflict (charge_id) do nothing;
$$;

create or replace function public.resolve_charge_url(
  p_charge_id text
) returns text
language sql stable set search_path = public as $$
  select page_url from charge_urls where charge_id = p_charge_id limit 1;
$$;

revoke execute on function public.store_charge_url from anon, authenticated;
revoke execute on function public.resolve_charge_url from anon, authenticated;
