-- POWER wallet: one currency refactor. Power is the ONLY spendable unit.
-- Peg: 1 PWR = $0.10 of prior scale, i.e. display power = stored cents / 10.
-- Every existing fold (board rank, chart buckets, day digests) keeps its
-- meaning and history stays continuous — legacy USD receipts render as
-- equal-value PWR through the single /10 formatter.
--
-- Ledger rules (append-only, nothing mutable):
--   kind='pack'   power bought via the payment webhook (project_id='', payload.sub keys the wallet)
--   kind='grant'  platform-granted power (signup claim; payload.id dedupes per grant type)
--   kind='vote'   spends (payload.sub set) debit the wallet AND credit a project as before

alter table public.receipts drop constraint if exists receipts_kind_check;
alter table public.receipts
  add constraint receipts_kind_check
  check (kind in ('vote', 'choke', 'view', 'link', 'pump', 'search', 'visit', 'submit', 'pack', 'grant', 'void'));

-- Grants are one-time PER ACCOUNT per grant id ('signup' = the 25-PWR
-- welcome claim): composite (grantId, sub) so every account gets its own.
drop index if exists public.uniq_grant_id;
create unique index if not exists uniq_grant_id_sub
  on public.receipts ((payload->>'id'), (payload->>'sub'))
  where kind = 'grant';

-- Wallet folds scan only these rows. vote rows carry payload.sub only when
-- spent by an authenticated account (legacy email-era votes stay unkeyed).
create index if not exists idx_wallet_sub
  on public.receipts ((payload->>'sub'), seq)
  where kind in ('pack', 'grant')
     or (kind = 'vote' and payload->>'sub' is not null);

comment on column public.receipts.payload is
  'kind=pack: {id:checkoutId, sub, power, paidCents}. kind=grant: {id:grantId, sub, power}. kind=vote spend rows add {sub}; ALL stored values are legacy cents-scale — display divides by 10 (1 PWR = 10 stored units).';

-- ── wallet primitives ────────────────────────────────────────────────────

-- Balance + signup-claim availability. Sub is session-owned, never client text.
create or replace function public.power_wallet(p_sub text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'power',
      coalesce((
        select sum((r.payload->>'power')::bigint)
        from receipts r
        where r.kind in ('pack','grant') and r.payload->>'sub' = p_sub
      ), 0)
      - coalesce((
        select sum((r.payload->>'amountCents')::bigint)
        from receipts r
        where r.kind = 'vote' and r.payload->>'sub' = p_sub
      ), 0),
    'claimed',
      exists (
        select 1 from receipts r
        where r.kind = 'grant' and r.payload->>'id' = 'signup' and r.payload->>'sub' = p_sub
      )
  );
$$;

-- The once-per-account welcome claim. User-triggered, claim anytime, never expires:
-- the unique index is the only gate and it lives forever.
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
    jsonb_build_object('id', 'signup', 'sub', p_sub, 'power', 250))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'dup');
  end if;
  return json_build_object('ok', true, 'rid', v_seq);
end;
$$;

-- Payment webhook side of a power purchase: idempotent on checkout id.
create or replace function public.grant_pack_power(
  p_checkout_id text, p_sub text, p_power bigint, p_paid_cents bigint
)
returns json
language plpgsql volatile set search_path = public as $$
declare v_seq bigint;
begin
  if p_sub is null or p_sub !~ '^[A-Za-z0-9_-]{6,64}$' then
    return json_build_object('ok', false, 'code', 'bad');
  end if;
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('pack', '', '',
    jsonb_build_object('id', p_checkout_id, 'sub', p_sub,
      'power', greatest(1, p_power), 'paidCents', greatest(0, coalesce(p_paid_cents, 0))))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'duplicate', true);
  end if;
  return json_build_object('ok', true, 'rid', v_seq);
end;
$$;

-- ── spending ─────────────────────────────────────────────────────────────

-- Spend power to pump. THE third money gate: fail-closed balance check under a
-- per-account advisory lock, nonce-idempotent, atomically folded with rank math
-- + live events exactly like credit_vote (same event shape downstream).
create or replace function public.spend_power(
  p_project text, p_sub text, p_nonce text, p_power bigint, p_label text,
  p_name text default '', p_avatar text default '', p_anon_uid text default '',
  p_client_id text default '', p_ref text default '', p_msg text default '',
  p_rating int default 0
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_ts timestamptz; v_ms bigint;
  r_from int; r_to int;
  v_bal bigint; v_spent bigint;
  v_msg text; v_rating int; v_avatar text; v_uid text;
begin
  -- validate BEFORE touching the ledger
  if p_sub is null or p_sub !~ '^[A-Za-z0-9_-]{6,64}$' then
    return json_build_object('ok', false, 'code', 'bad');
  end if;
  if p_nonce is null or p_nonce !~ '^[A-Za-z0-9_-]{8,80}$' then
    return json_build_object('ok', false, 'code', 'bad');
  end if;
  -- power arrives in DISPLAY units (integer PWR); store as legacy cents ×10,
  -- multiples of five so the 25-POWER welcome claim pours cleanly
  if p_power is null or p_power < 5 or p_power > 50000 or p_power % 5 <> 0 then
    return json_build_object('ok', false, 'code', 'size');
  end if;
  p_power := p_power * 10;
  v_msg := nullif(trim(regexp_replace(coalesce(p_msg,''), '[[:cntrl:]]', '', 'g')), '');
  if char_length(v_msg) > 160 then
    v_msg := left(v_msg, 160);
  end if;
  v_rating := coalesce(p_rating, 0);
  if v_rating < 1 or v_rating > 5 then v_rating := 0; end if;
  v_avatar := '';
  if left(coalesce(p_avatar, ''), 44) = 'https://pbs.twimg.com/profile_images/'
     and char_length(p_avatar) <= 300 then
    v_avatar := p_avatar;
  end if;
  v_uid := '';
  if p_anon_uid ~ '^anon#[0-9a-f]{6}$' and coalesce(p_name, '') = '' then
    v_uid := p_anon_uid;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wallet:' || p_sub, 0));

  begin
    insert into receipts (kind, project_id, ip_hash, payload)
    values ('vote', p_project, '',
      jsonb_build_object('id', p_nonce, 'amountCents', p_power,
        'tier', p_label, 'sub', p_sub,
        'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id,
        'msg', nullif(v_msg,''),
        'rating', case when v_rating between 1 and 5 then v_rating end,
        'avatar', case when coalesce(p_name,'') <> '' and v_avatar <> '' then v_avatar end,
        'uid', nullif(v_uid,'')))
    on conflict do nothing
    returning seq, ts into v_seq, v_ts;
  exception when unique_violation then
    return json_build_object('ok', false, 'code', 'dup');
  end;

  if v_seq is null then
    return json_build_object('ok', false, 'code', 'dup');
  end if;

  select coalesce(sum((r.payload->>'power')::bigint), 0)
           - coalesce(sum((r.payload->>'amountCents')::bigint), 0)
    into v_bal
    from receipts r
    where (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
       or (r.kind = 'vote' and r.payload->>'sub' = p_sub);

  -- overdraft → abort the whole transaction (receipt rolls back too)
  if v_bal < 0 then
    raise exception 'ock_broke';
  end if;
  v_spent := v_bal; -- running post-spend balance for the response

  v_ms := (extract(epoch from v_ts)*1000)::bigint;

  select position into r_from from (
    select p.id,
           row_number() over (
             order by coalesce(sum((r.payload->>'amountCents')::bigint) filter (where r.seq <> v_seq),0) desc,
                      p.created_at asc) as position
    from projects p left join receipts r on r.project_id = p.id
    group by p.id, p.created_at
  ) t where t.id = p_project;
  select position into r_to from (
    select p.id,
           row_number() over (
             order by sum((r.payload->>'amountCents')::bigint) desc, p.created_at asc) as position
    from projects p join receipts r on r.project_id = p.id
    group by p.id, p.created_at
  ) t where t.id = p_project;

  insert into events (type, project_id, payload) values ('vote', p_project,
    jsonb_build_object('type','vote','projectId',p_project,'tier',p_label,
      'amountCents',p_power,'name',p_name,'forClient',p_client_id,
      'ref',p_nonce,'msg',nullif(v_msg,''),'rating',v_rating,
      'rid',v_seq,'receiptKind','vote','ts',v_ms)
    || case when coalesce(p_name,'') <> '' and v_avatar <> '' then
      jsonb_build_object('avatar', v_avatar)
    else '{}'::jsonb end
    || case when v_uid <> '' then jsonb_build_object('uid', v_uid) else '{}'::jsonb end);

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'balance', v_spent, 'rid', v_seq, 'from', r_from, 'to', r_to);
exception
  when raise_exception then
    return json_build_object('ok', false, 'code', 'broke');
end;
$$;

comment on function public.spend_power(text, text, text, bigint, text, text, text, text, text, text, text, int) is
  'Power spend = pump. Advisory-locked per sub, nonce-deduped via uniq_vote_checkout, overdraft aborts the tx. Event payload matches credit_vote so all feed/ticker/SEO surfaces work unchanged.';

-- ── profile ledger ───────────────────────────────────────────────────────

-- Own-wallet history: credits (packs+grants) and spends, newest first.
create or replace function public.power_ledger(
  p_sub text, p_page int default 1, p_per int default 20
)
returns table (
  rid bigint, kind text, project_id text, ts timestamptz,
  power bigint, flow text, label text, msg text, who text
)
language sql stable set search_path = public as $$
  select r.seq,
         r.kind,
         r.project_id,
         r.ts,
         coalesce((r.payload->>'power')::bigint, (r.payload->>'amountCents')::bigint, 0),
         case when r.kind = 'vote' then 'out' else 'in' end,
         coalesce(r.payload->>'tier', ''),
         coalesce(r.payload->>'msg', ''),
         coalesce(r.payload->>'name',
                  case when r.payload->>'uid' is not null then r.payload->>'uid' else '' end)
  from receipts r
  where (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
     or (r.kind = 'vote' and r.payload->>'sub' = p_sub)
  order by r.seq desc
  limit least(greatest(p_per, 1), 100)
  offset greatest(p_page - 1, 0) * least(greatest(p_per, 1), 100);
$$;

-- Page count companion for pagination UI.
create or replace function public.power_ledger_count(p_sub text)
returns bigint
language sql stable set search_path = public as $$
  select count(*)
  from receipts r
  where (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
     or (r.kind = 'vote' and r.payload->>'sub' = p_sub);
$$;

-- Post-topup confirmation lookup (success page poll), mirror of credit_lookup.
create or replace function public.pack_lookup(p_checkout_id text)
returns table (rid bigint, sub text, power bigint, paid_cents bigint, ts timestamptz)
language sql stable set search_path = public as $$
  select r.seq, r.payload->>'sub', (r.payload->>'power')::bigint,
         coalesce((r.payload->>'paidCents')::bigint, 0), r.ts
  from receipts r
  where r.kind = 'pack' and r.payload->>'id' = p_checkout_id
  limit 1;
$$;
