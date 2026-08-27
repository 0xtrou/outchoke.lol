-- spend_power unit fix + ledger repair.
--
-- BUG: the pump route passed p_power in STORED scale (display × 10) while the
-- SQL contract (and its own comment) expects DISPLAY units — the function then
-- multiplies by 10 again. Every wallet-keyed vote since 20260828000003 was
-- therefore debited/recorded at 10× display power: small pours silently
-- overcharged (30 PWR pump lands as 300 PWR), and any spend above
-- balance/10 hit the overdraft abort → "broke" even with ample balance
-- (5,025 PWR wallet could not pour 5,000).
--
-- Fix here, three parts:
--   1. repair: divide amountCents by 10 on every wallet-keyed vote row
--      (spend_power is the ONLY writer stamping payload.sub on votes, and the
--      route sent stored scale from day one — predicate is exact; legacy
--      credit_vote rows carry no sub and are untouched).
--   2. spend_power: broke rejection now returns the pre-spend folded balance
--      (stored scale) so the 402 can show the REAL number instead of the
--      client's possibly-stale wallet chip.
--   3. projection re-fold: project_stats is an additive fold (a receipt
--      UPDATE never heals it) and chart_buckets only recomputes touched
--      buckets — truncate stats + reset both checkpoints so the 5s pg_cron
--      jobs replay the repaired ledger from zero (documented recovery path).
--      day_digest / project_day_digest / donor folds read the ledger live and
--      self-heal; events are transient.

-- ── 1. repair wallet-keyed vote amounts to true stored scale ──────────────
update public.receipts
set payload = jsonb_set(payload, '{amountCents}',
      to_jsonb(((payload->>'amountCents')::bigint / 10)))
where kind = 'vote'
  and payload->>'sub' is not null
  and coalesce((payload->>'amountCents')::bigint, 0) > 0;

-- ── 2. spend_power: unchanged contract, broke now carries the balance ─────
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
    -- the only raise is the overdraft abort; v_bal is the POST-spend fold,
    -- so pre-spend balance = v_bal + p_power (stored scale)
    return json_build_object('ok', false, 'code', 'broke',
      'balance', coalesce(v_bal, 0) + p_power);
end;
$$;

comment on function public.spend_power(text, text, text, bigint, text, text, text, text, text, text, text, int) is
  'Power spend = pump. p_power arrives in DISPLAY PWR units (route sends integer PWR, not stored). Advisory-locked per sub, nonce-deduped via uniq_vote_checkout, overdraft aborts the tx; broke rejection carries the real folded balance (stored scale). Event payload matches credit_vote so all feed/ticker/SEO surfaces work unchanged.';

-- ── 3. re-fold projections from the repaired ledger ───────────────────────
-- Hold both aggregator locks so a 5s cron tick can't interleave between the
-- truncate and the checkpoint reset; next ticks then replay from zero.
do $$
begin
  perform pg_advisory_lock(hashtext('outchoke:stats'));
  perform pg_advisory_lock(hashtext('outchoke:buckets'));
  truncate table public.project_stats;
  perform public.checkpoint_set('stats', 0);
  perform public.checkpoint_set('buckets', 0);
  perform pg_advisory_unlock(hashtext('outchoke:buckets'));
  perform pg_advisory_unlock(hashtext('outchoke:stats'));
end $$;
