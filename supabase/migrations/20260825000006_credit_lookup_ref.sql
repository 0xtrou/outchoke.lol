-- Success-page correlation: the vote event carries the payment checkout id
-- (ref) so /success can match its own credit on the live feed, and
-- credit_lookup() gives the page an authoritative DB answer regardless of SSE.

create or replace function public.credit_vote(
  p_project text, p_checkout_id text, p_amount_cents bigint, p_tier text,
  p_name text default '', p_ref text default '', p_client_id text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare
  v_seq bigint; v_before bigint; v_after bigint;
  r_from int; r_to int; v_ts timestamptz; v_ms bigint;
begin
  insert into receipts (kind, project_id, ip_hash, payload)
  values ('vote', p_project, '',
    jsonb_build_object('id', p_checkout_id, 'amountCents', p_amount_cents,
      'tier', p_tier, 'name', p_name, 'ref', nullif(p_ref,''), 'client', p_client_id))
  on conflict do nothing
  returning seq, ts into v_seq, v_ts;

  if v_seq is null then
    return json_build_object('ok', false, 'duplicate', true);
  end if;

  v_ms := (extract(epoch from v_ts)*1000)::bigint;

  select coalesce(sum((r2.payload->>'amountCents')::bigint),0) into v_before
    from receipts r2 where r2.project_id = p_project and r2.seq <> v_seq;
  v_after := v_before + p_amount_cents;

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
    jsonb_build_object('type','vote','projectId',p_project,'tier',p_tier,
      'amountCents',p_amount_cents,'name',p_name,'forClient',p_client_id,
      'ref',p_checkout_id,'ts',v_ms));

  if r_from is not null and r_to is not null and r_to < r_from then
    insert into events (type, project_id, payload) values ('overtake', p_project,
      jsonb_build_object('type','overtake','projectId',p_project,'from',r_from,'to',r_to,'ts',v_ms));
  end if;

  return json_build_object('ok', true, 'from', r_from, 'to', r_to);
end;
$$;

-- Authoritative post-payment lookup: what did THIS checkout actually credit?
create or replace function public.credit_lookup(p_checkout_id text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'projectId', r.project_id,
    'tier', r.payload->>'tier',
    'amountCents', (r.payload->>'amountCents')::bigint,
    'name', coalesce(r.payload->>'name',''),
    'ts', (extract(epoch from r.ts)*1000)::bigint
  )
  from receipts r
  where r.kind = 'vote' and r.payload->>'id' = p_checkout_id;
$$;
