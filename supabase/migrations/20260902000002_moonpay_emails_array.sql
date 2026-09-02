-- moonpay_email → moonpay_emails: buyers may check out with different emails
-- across purchases; keep them all, deduped (writes are lowercased so distinct
-- is case-safe). Marketing email column untouched — promo sends still target
-- users.email only.

-- the old lower(moonpay_email) btree index must go FIRST — its expression
-- breaks the column type change otherwise
drop index if exists idx_users_moonpay_email;

alter table public.users rename column moonpay_email to moonpay_emails;
alter table public.users alter column moonpay_emails type text[] using array[moonpay_emails];
create index if not exists idx_users_moonpay_emails on public.users using gin (moonpay_emails);

comment on column public.users.moonpay_emails is
  'Billing/receipt emails captured from MoonPay checkouts attributed to this sub. Receipt data, NOT promo consent. Deduped, lowercased.';

-- Push-unique semantics: append, then distinct (all writes lowercased upstream,
-- so plain distinct is case-safe). Insert path primes the array on first buy.
create or replace function public.upsert_user_billing_email(
  p_sub text, p_email text
) returns void
language sql volatile set search_path = public as $$
  insert into users (sub, moonpay_emails, updated_at)
  values (p_sub, array[lower(trim(p_email))], now())
  on conflict (sub) do update
    set moonpay_emails = (
          select coalesce(array_agg(distinct e), users.moonpay_emails)
          from unnest(users.moonpay_emails || excluded.moonpay_emails) as e
        ),
        updated_at = now();
$$;

revoke execute on function public.upsert_user_billing_email from anon, authenticated;
