-- Ranking v2: total $ votes first; ties broken by weighted engagement
--   score = chokes*3 + (link_clicks + pump_opens)*1 + views*1
-- (created_at stays as the final deterministic tiebreak).
-- Also: choke clicks events carry forClient so a buyer's own tab can
-- confirm its choke on the live feed (mirrors vote events).

create or replace function public.board(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, ref_cents bigint,
  engagement_score bigint,
  rank bigint
)
language sql stable set search_path = public as $$
  select p.id, p.name, p.domain, p.tagline, p.emoji, p.house, p.is_seed,
    (extract(epoch from p.created_at)*1000)::bigint,
    coalesce(s.usd_cents,0), coalesce(s.votes,0), coalesce(s.chokes,0),
    coalesce(s.views,0), coalesce(s.link_clicks,0), coalesce(s.pump_opens,0),
    coalesce(s.ref_cents,0),
    (coalesce(s.chokes,0)*3 + coalesce(s.views,0)
      + coalesce(s.link_clicks,0) + coalesce(s.pump_opens,0))::bigint,
    (row_number() over (
       order by coalesce(s.usd_cents,0) desc,
                coalesce(s.chokes,0)*3 + coalesce(s.views,0)
                  + coalesce(s.link_clicks,0) + coalesce(s.pump_opens,0) desc,
                p.created_at asc))::bigint as rank
  from projects p
  left join project_stats s on s.project_id = p.id
  order by p.created_at asc limit p_limit
$$;

comment on function public.board(int) is
  'Projection-only read. Order: folded usd DESC, engagement score DESC (chokes x3 + links + pumps + views), created ASC.';

create or replace function public.choke_consume(
  p_proof text, p_project text, p_ip_hash text, p_cooldown_sec int,
  p_client_id text default ''
) returns json
language plpgsql volatile set search_path = public as $$
declare v_uuid uuid; v_until timestamptz; v_seq bigint;
begin
  delete from choke_proofs
  where proof = p_proof::uuid and expires_at > now()
  returning proof into v_uuid;
  if v_uuid is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into choke_cooldowns (ip_hash, until)
  values (p_ip_hash, now() + make_interval(secs => p_cooldown_sec))
  on conflict (ip_hash) do nothing
  returning until into v_until;
  if v_until is null then
    select until into v_until from choke_cooldowns where ip_hash = p_ip_hash;
    return json_build_object('ok', false, 'code', 'tired',
      'retryAfter', greatest(1, ceil(extract(epoch from (v_until - now())))::int));
  end if;

  insert into receipts (kind, project_id, ip_hash, payload)
  values ('choke', p_project, p_ip_hash, jsonb_build_object('proof', p_proof, 'n', 1))
  on conflict do nothing
  returning seq into v_seq;
  if v_seq is null then
    return json_build_object('ok', false, 'code', 'hands');
  end if;

  insert into events (type, project_id, payload) values ('clicks', p_project,
    jsonb_build_object('type','clicks','projectId',p_project,'n',1,'forClient',p_client_id,
      'ts',(extract(epoch from now())*1000)::bigint));

  return json_build_object('ok', true, 'url', 'https://' || p_project);
end;
$$;
