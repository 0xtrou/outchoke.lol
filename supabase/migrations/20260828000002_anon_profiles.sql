-- ANON PROFILES: anonymous actors become navigable. A stable anon# tag
-- (sha256(X sub)[0:6]) now resolves to a real pumper profile at
-- /u/anon%23xxxxxx — the same contract dkey profiles have — so listing /
-- choke receipts minted by opted-anon users finally carry an identity LINK
-- instead of dead text. Voters stay reachable by both keys.

-- donor_page gains an uid arm: one function, two namespaces.
create or replace function public.donor_page(p_key text)
returns json
language sql stable set search_path = public as $$
  with uid_arm as (
    -- pseudonymous namespace: aggregates live off the ledger; shape mirrors
    -- the dkey arm exactly ({donor, donations}) so /u renders one way
    select json_build_object(
      'donor', json_build_object(
        'donorKey', p_key,
        'who', p_key,
        'totalCents', coalesce(agg.cents, 0),
        'votes', coalesce(agg.votes, 0),
        'lastTier', coalesce(latest.tier, ''),
        'lastTs', coalesce((extract(epoch from latest.ts)*1000)::bigint, 0)),
      'donations', coalesce((
        select json_agg(json_build_object(
          'rid', r.seq, 'projectId', r.project_id,
          'amountCents', 0,
          'tier', r.payload->>'tier',
          'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
        from receipts r
        where r.payload->>'uid' = p_key and r.kind in ('vote','submit')), '[]'::json)
    ) as p
    from (select 1) one
    left join lateral (
      select sum((r.payload->>'amountCents')::bigint) as cents,
             sum(coalesce((r.payload->>'n')::int,1)) as votes
      from receipts r
      where r.kind='vote' and r.payload->>'uid' = p_key
    ) agg on true
    left join lateral (
      select r.payload->>'tier' as tier, max(r.ts) as ts
      from receipts r
      where r.payload->>'uid' = p_key and r.kind in ('vote','submit')
      group by r.payload->>'tier'
      order by max(r.ts) desc
      limit 1
    ) latest on true
    where p_key ~ '^anon#[0-9a-f]{6}$'
  ),
  dkey_arm as (
    select json_build_object(
      'donor', (
        select json_build_object(
          'donorKey', dn.donor_key,
          'who', coalesce(
            (select rn.payload->>'name' from receipts rn
              where rn.kind='vote' and rn.payload->>'dkey' = dn.donor_key
                and lower(coalesce(rn.payload->>'name','')) not in ('', 'anon')
              order by rn.seq desc limit 1),
            (select ru.payload->>'uid' from receipts ru
              where ru.kind='vote' and ru.payload->>'dkey' = dn.donor_key
                and coalesce(ru.payload->>'uid','') <> ''
              order by ru.seq desc limit 1),
            'anon#' || left(md5(dn.donor_key), 6)),
          'totalCents', dn.total_cents, 'votes', dn.votes,
          'lastTier', dn.last_tier,
          'lastTs', (extract(epoch from dn.last_ts)*1000)::bigint)
        from donors dn where dn.donor_key = p_key),
      'donations', coalesce((
        select json_agg(json_build_object(
          'rid', r.seq, 'projectId', r.project_id,
          'amountCents', (r.payload->>'amountCents')::bigint,
          'tier', r.payload->>'tier',
          'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
        from receipts r
        where r.kind='vote' and r.payload->>'dkey' = p_key), '[]'::json)
    ) as p
    where p_key !~ '^anon#[0-9a-f]{6}$'
  )
  select coalesce(u.p, d.p) from uid_arm u full join dkey_arm d on false;
$$;

comment on function public.donor_page(text) is
  'Pumper profile for BOTH namespaces: email-dkey and pseudonymous anon# uid; uid profiles aggregate live off the ledger.';

-- donor_receipts serves the uid namespace too — and unlike the vote-only
-- dkey view, anon profiles surface their LISTINGS here (that receipt is the
-- reason an uid exists).
create or replace function public.donor_receipts(
  p_key text, p_page int default 1, p_per int default 20
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.project_id, r.ts,
      r.payload->>'tier' as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents,
      r.payload->>'msg' as msg,
      coalesce((r.payload->>'rating')::int, 0) as rating
    from receipts r
    where (r.payload->>'dkey' = p_key and r.kind = 'vote')
       or (p_key ~ '^anon#[0-9a-f]{6}$'
           and r.payload->>'uid' = p_key
           and r.kind in ('vote', 'submit'))
  ),
  total as (select count(*)::int as n from hist)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / greatest(p_per, 1))::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rid', seq, 'kind', kind, 'projectId', project_id,
        'ts', (extract(epoch from ts) * 1000)::bigint,
        'tier', coalesce(tier, ''), 'amountCents', cents,
        'msg', coalesce(msg, ''), 'rating', rating))
      from (
        select * from hist
        order by ts desc, seq desc
        limit least(greatest(p_per, 1), 50)
        offset (greatest(p_page, 1) - 1) * greatest(p_per, 1)
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.donor_receipts(text, int, int) is
  'Pumper history across namespaces: dkey sees their votes; anon# uid sees votes + their own listings, newest-first.';

-- Row-level plumbing so tables can hyperlink every identity:
-- receipts store payload.uid ONLY on anonymous actions, so exposing it is
-- safe-by-construction (public rows never carry it alongside a handle).
create or replace function public.project_history(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.ts,
      r.payload->>'dkey' as dkey,
      coalesce(r.payload->>'uid', '') as uid,
      r.payload->>'tier' as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents,
      r.payload->>'msg' as msg,
      coalesce((r.payload->>'rating')::int, 0) as rating,
      case when r.kind = 'vote'
           then public.receipt_vote_who(r.payload)
           else public.receipt_choke_who(r.payload) end as who
    from receipts r
    where r.project_id = p_project and r.kind in ('vote', 'choke', 'submit')
  ),
  total as (select count(*)::int as n from hist)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rid', seq, 'kind', kind, 'ts', (extract(epoch from ts)*1000)::bigint,
        'who', who, 'dkey', coalesce(dkey, ''), 'uid', uid,
        'tier', coalesce(tier, ''),
        'amountCents', cents, 'msg', coalesce(msg, ''), 'rating', rating))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
$$;

create or replace function public.receipt_public(p_kind text, p_rid bigint)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'rid', r.seq,
    'kind', r.kind,
    'projectId', r.project_id,
    'ts', (extract(epoch from r.ts) * 1000)::bigint,
    'tier', coalesce(r.payload ->> 'tier', ''),
    'amountCents', coalesce((r.payload ->> 'amountCents')::bigint, 0),
    'who', case when r.kind = 'vote'
                then public.receipt_vote_who(r.payload)
                else public.receipt_choke_who(r.payload) end,
    'dkey', coalesce(r.payload ->> 'dkey', ''),
    'uid', coalesce(r.payload ->> 'uid', ''),
    'avatar', case when coalesce(r.payload ->> 'name', '') <> ''
                   then coalesce(r.payload ->> 'avatar', '') else '' end,
    'twHandle', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twHandle', '') else '' end,
    'twAvatar', case when coalesce((r.payload ->> 'show')::boolean, false)
                     then coalesce(r.payload ->> 'twAvatar', '') else '' end,
    'msg', coalesce(r.payload ->> 'msg', ''),
    'rating', coalesce((r.payload ->> 'rating')::int, 0)
  )
  from receipts r
  where r.seq = p_rid
    and r.kind = (
      case when lower(coalesce(p_kind, '')) = 'pump' then 'vote' else lower(coalesce(p_kind, '')) end
    )
    and r.kind in ('vote', 'choke', 'submit');
$$;

revoke execute on function public.donor_receipts(text, int, int) from anon, authenticated;

comment on function public.project_history(text, int, int) is
  'Whitelisted rows carry uid alongside who/dkey so UI can hyperlink every actor.';
comment on function public.receipt_public(text, bigint) is
  'Adds uid (anon-row only by construction) so receipt pages can deep-link anon profiles.';
