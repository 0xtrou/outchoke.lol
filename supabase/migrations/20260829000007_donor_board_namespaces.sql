-- donor_board/donor_page: three-namespace pumper keying, mirroring
-- project_donors (20260829000004). The old defs read the `donors` projection,
-- whose fold is gated on payload dkey — a field spend_power has NEVER written
-- (it stamps uid or @handle). Result: /u was structurally empty for every
-- auth-era pump. Aggregate receipts live instead; the donors projection
-- becomes vestigial (kept, harmless).

create or replace function public.donor_board(p_limit int default 100)
returns table (
  rank bigint, donor_key text, who text,
  total_cents bigint, votes bigint, last_tier text, last_ts bigint
)
language sql stable set search_path = public as $$
  with keyed as (
    select r.seq, r.ts, r.payload,
      coalesce(
        nullif(r.payload->>'dkey', ''),
        nullif(r.payload->>'uid', ''),
        case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
             then r.payload->>'name' end
      ) as dkey
    from receipts r where r.kind = 'vote'
  ),
  agg as (
    select k.dkey,
      sum((k.payload->>'amountCents')::bigint) as cents,
      sum(coalesce((k.payload->>'n')::int, 1)) as votes,
      (array_agg(k.payload->>'tier' order by k.seq desc))[1] as tier,
      max(k.ts) as last_ts,
      case
        when k.dkey like 'anon#%' or k.dkey like '@%' then k.dkey
        else coalesce(
          (array_agg(case when lower(coalesce(k.payload->>'name', '')) not in ('', 'anon')
                          then k.payload->>'name' end order by k.seq desc))[1],
          (array_agg(nullif(k.payload->>'uid', '') order by k.seq desc))[1],
          'anon#' || left(md5(k.dkey), 6))
      end as who
    from keyed k
    where k.dkey is not null
    group by k.dkey
  ),
  ranked as (
    select row_number() over (order by cents desc, last_ts asc)::bigint as rk,
      a.dkey, a.who, a.cents, a.votes, a.tier, a.last_ts
    from agg a order by cents desc, last_ts asc
  )
  select rk, dkey, who, cents, votes, tier,
    (extract(epoch from last_ts)*1000)::bigint
  from ranked order by rk asc limit p_limit
$$;

create or replace function public.donor_page(p_key text)
returns json
language sql stable set search_path = public as $$
  select json_build_object(
    'donor', (
      select json_build_object(
        'donorKey', p_key,
        'who', coalesce(
          (array_agg(case when lower(coalesce(r.payload->>'name', '')) not in ('', 'anon')
                          then r.payload->>'name' end order by r.seq desc))[1],
          (array_agg(nullif(r.payload->>'uid', '') order by r.seq desc))[1],
          case when p_key like 'anon#%' or p_key like '@%' then p_key
               else 'anon#' || left(md5(p_key), 6) end),
        'totalCents', coalesce(sum((r.payload->>'amountCents')::bigint), 0),
        'votes', coalesce(sum(coalesce((r.payload->>'n')::int, 1)), 0),
        'lastTier', coalesce((array_agg(r.payload->>'tier' order by r.seq desc))[1], ''),
        'lastTs', (extract(epoch from max(r.ts))*1000)::bigint)
      from receipts r
      where r.kind = 'vote'
        and coalesce(
              nullif(r.payload->>'dkey', ''),
              nullif(r.payload->>'uid', ''),
              case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                   then r.payload->>'name' end
            ) = p_key),
    'donations', coalesce((
      select json_agg(json_build_object(
        'rid', r.seq, 'projectId', r.project_id,
        'amountCents', (r.payload->>'amountCents')::bigint,
        'tier', r.payload->>'tier',
        'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
      from receipts r
      where r.kind = 'vote'
        and coalesce(
              nullif(r.payload->>'dkey', ''),
              nullif(r.payload->>'uid', ''),
              case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
                   then r.payload->>'name' end
            ) = p_key), '[]'::json)
  );
$$;

comment on function public.donor_board(int) is
  'Global pumper ranks keyed across all three identity namespaces (legacy dkey, anon# uid, @handle), aggregated live off the ledger.';
comment on function public.donor_page(text) is
  'Pumper profile keyed the same three ways; who + whitelisted donation rows only.';
