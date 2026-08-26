-- Read-only helper so the choke route can learn its receipt id AFTER the
-- atomic burn (the proof itself is consumed inside choke_consume, but the
-- route still knows the value). Whitelist-safe: returns only receipts.seq.
create or replace function public.receipt_seq_for_proof(p_proof text)
returns bigint
language sql stable security definer set search_path = public as $$
  select r.seq
  from receipts r
  where r.kind = 'choke' and r.payload ->> 'proof' = p_proof
  order by r.seq desc
  limit 1;
$$;

revoke execute on function public.receipt_seq_for_proof(text) from anon, authenticated;

comment on function public.receipt_seq_for_proof(text) is
  'SEO/IndexNow projection: resolve a choke receipt seq from its one-time proof without exposing payload.';
