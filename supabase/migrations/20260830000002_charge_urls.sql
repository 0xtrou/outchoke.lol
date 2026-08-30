-- Charge URL mapping: stores hel.io pageUrl at charge creation time
-- so the moonpay-link redirect endpoint can resolve it later.
-- The pageUrl (e.g. moonpay.dev.hel.io/charge/{uuid-token}) is only returned
-- from the charge creation API and cannot be reconstructed from the charge ID.

create table if not exists public.charge_urls (
  charge_id text primary key,
  page_url text not null,
  created_at timestamptz not null default now()
);

alter table public.charge_urls enable row level security;

comment on table public.charge_urls is
  'Mapping of hel.io charge IDs to their hosted pageUrl, stored at charge creation for later receipt link resolution.';
