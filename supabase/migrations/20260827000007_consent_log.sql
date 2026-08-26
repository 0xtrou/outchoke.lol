-- Best-effort server-side consent evidence (chargeback defense): every
-- terms accept/decline fires a fire-and-forget POST /api/consent which
-- appends here keyed by ipHash + optional session sub. NOTHING reads this
-- table at action time and no consent check exists server-side — the
-- device gate in components/TermsGate.tsx remains the UX source of truth.

create table if not exists public.consent_log (
  id         bigint generated always as identity primary key,
  k          text not null,
  v          text not null,
  declined   boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.consent_log is
  'Append-only terms accept/decline evidence log; device gate remains UX source of truth.';

create index if not exists idx_consent_log_created on public.consent_log (created_at);

alter table public.consent_log enable row level security;

-- best-effort consent evidence; device gate remains UX source of truth.
