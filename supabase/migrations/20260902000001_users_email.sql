-- Users: roster keyed by the X account id (sub).
-- Identity itself still lives in the signed session cookie (see lib/session.ts).
-- TWO email concepts, deliberately separate:
--   email         = MARKETING email — user-consented only (future settings/claim
--                   flow). NULL until the user hands it over. This is the only
--                   column promo sends may target.
--   moonpay_email = BILLING/receipt contact captured from the checkout the sub
--                   initiated. NOT marketing consent — reconciliation/disputes
--                   and (someday) a "add your email for promos" suggestion.
-- PII stays OUT of receipts payloads; this table is private (RLS on, zero
-- policies, service-key only access, same posture as the rest of the ledger).

create table if not exists public.users (
  sub text primary key,
  email text,
  moonpay_email text,
  handle text,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;

-- Billing-email dedupe across accounts (one human, two X accounts = two rows).
create index if not exists idx_users_moonpay_email on public.users (lower(moonpay_email)) where moonpay_email is not null;
create index if not exists idx_users_email on public.users (lower(email)) where email is not null;

comment on table public.users is
  'Per-account roster: sub (X id) + consented marketing email + MoonPay billing email (receipt only, NOT promo consent) + last-seen X profile. Private; service-key only.';

-- Billing email from a MoonPay checkout attributed to this sub (service_role only).
create or replace function public.upsert_user_billing_email(
  p_sub text, p_email text
) returns void
language sql volatile set search_path = public as $$
  insert into users (sub, moonpay_email, updated_at)
  values (p_sub, lower(trim(p_email)), now())
  on conflict (sub) do update
    set moonpay_email = excluded.moonpay_email,
        updated_at = now();
$$;

create or replace function public.upsert_user_profile(
  p_sub text, p_handle text, p_name text
) returns void
language sql volatile set search_path = public as $$
  insert into users (sub, handle, name, updated_at)
  values (p_sub, p_handle, p_name, now())
  on conflict (sub) do update
    set handle = excluded.handle,
        name = excluded.name,
        updated_at = now();
$$;

-- Marketing email opt-in — call only from a user-initiated, consented surface.
create or replace function public.set_user_marketing_email(
  p_sub text, p_email text
) returns void
language sql volatile set search_path = public as $$
  insert into users (sub, email, updated_at)
  values (p_sub, lower(trim(p_email)), now())
  on conflict (sub) do update
    set email = excluded.email,
        updated_at = now();
$$;

revoke execute on function public.upsert_user_billing_email from anon, authenticated;
revoke execute on function public.upsert_user_profile from anon, authenticated;
revoke execute on function public.set_user_marketing_email from anon, authenticated;
