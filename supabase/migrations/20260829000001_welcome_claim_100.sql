-- Welcome claim bumped 25 → 100 PWR (stored 250 → 1000).
-- The amount lives HERE on purpose: grant_signup_power sizes the receipt
-- server-side, the client sends nothing but its session sub, and the same
-- one-time-per-account unique index ((payload->>'id') = 'signup' × sub)
-- keeps it unrepeatable. Bumping the number cannot be replayed by old accounts.
create or replace function public.grant_signup_power(p_sub text)
returns json
language plpgsql volatile set search_path = public as $$
declare v_seq bigint;
begin
  if p_sub is null or p_sub !~ '^[A-Za-z0-9_-]{6,64}$' then
    return json_build_object('ok', false, 'code', 'bad');
  end if;
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('grant', '', '',
    jsonb_build_object('id', 'signup', 'sub', p_sub, 'power', 1000))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'dup');
  end if;
  return json_build_object('ok', true, 'rid', v_seq);
end;
$$;
