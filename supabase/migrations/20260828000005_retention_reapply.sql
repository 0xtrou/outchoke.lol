-- RETENTION: extend purge_expired with the guarantees AGENTS.md already
-- advertised + bounded growth for non-money ledger surface.
--   - auth_debug        > 30 days  (was documented, never implemented)
--   - consent_log       > 180 days (unbounded since creation)
--   - receipts where kind in ('view','link','search','visit') > 90 days
--     ("soft" interaction receipts are folded into projections at fold
--     time; only money kinds vote/choke/pump are forever)
-- Everything the old body did stays byte-for-byte.

create or replace function public.purge_expired()
returns json
language plpgsql volatile set search_path = public as $$
declare
  v_events bigint;
  v_auth bigint;
  v_consent bigint;
  v_receipts bigint;
begin
  delete from events where ts < now() - interval '24 hours';
  get diagnostics v_events = row_count;
  delete from choke_challenges where expires_at < now();
  delete from choke_proofs where expires_at < now();
  delete from choke_cooldowns where until < now();
  delete from rate_limits where expires_at < now();
  delete from viewers where last_seen < now() - interval '10 minutes';
  -- documented but previously missing
  delete from auth_debug where ts < now() - interval '30 days';
  get diagnostics v_auth = row_count;
  -- consent evidence ages out after 180d; current state lives app-side
  delete from consent_log where created_at < now() - interval '180 days';
  get diagnostics v_consent = row_count;
  -- soft receipt kinds age out; projections keep their totals
  delete from receipts
    where kind in ('view', 'link', 'search', 'visit')
      and ts < now() - interval '90 days';
  get diagnostics v_receipts = row_count;
  return json_build_object(
    'events', v_events,
    'auth_debug', v_auth,
    'consent_log', v_consent,
    'soft_receipts', v_receipts
  );
end;
$$;

comment on function public.purge_expired() is
  'Daily hygiene: ops tables + auth_debug(30d) + consent_log(180d) + soft receipt kinds(90d). Money receipts are forever.';
