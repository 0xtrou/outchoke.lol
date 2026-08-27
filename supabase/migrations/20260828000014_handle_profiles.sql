-- HANDLE PROFILES: opted-in public identity becomes navigable. New-auth
-- public pumps stamp payload.name = '@handle' (server-side, from the X
-- session) but carry NO page key — donor_page only knew anon# (uid arm) and
-- legacy email dkeys, so /u/_trou3 404'd while /u/anon%23xxxxxx worked.
--
-- donor_page/donor_receipts gain a handle arm keyed on '@handle' (URL may
-- carry it bare or @-prefixed). Aggregates compute live off the ledger like
-- the uid arm; amounts stay REAL here (public identity, same data already on
-- each opted-in receipt page — unlike anon profiles, which zero them).
--
-- The arm only claims a key when at least one vote receipt carries that
-- @handle — zero-data handles fall through to the dkey arm (or 404), so a
-- short-hex handle can never shadow a real legacy dkey page.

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
  handle_arm as (
    -- opted-in public namespace: key = '@handle' (or bare handle in the URL)
    select json_build_object(
      'donor', json_build_object(
        'donorKey', '@' || h.handle,
        'who', '@' || h.handle,
        'totalCents', coalesce(agg.cents, 0),
        'votes', coalesce(agg.votes, 0),
        'lastTier', coalesce(latest.tier, ''),
        'lastTs', coalesce((extract(epoch from latest.ts)*1000)::bigint, 0)),
      'donations', coalesce((
        select json_agg(json_build_object(
          'rid', r.seq, 'projectId', r.project_id,
          'amountCents', (r.payload->>'amountCents')::bigint,
          'tier', r.payload->>'tier',
          'ts', (extract(epoch from r.ts)*1000)::bigint) order by r.seq desc)
        from receipts r
        where r.kind = 'vote' and r.payload->>'name' = '@' || h.handle), '[]'::json)
    ) as p
    from (select regexp_replace(p_key, '^@', '') as handle) h
    left join lateral (
      select sum((r.payload->>'amountCents')::bigint) as cents,
             sum(coalesce((r.payload->>'n')::int,1)) as votes
      from receipts r
      where r.kind='vote' and r.payload->>'name' = '@' || h.handle
    ) agg on true
    left join lateral (
      select r.payload->>'tier' as tier, max(r.ts) as ts
      from receipts r
      where r.kind='vote' and r.payload->>'name' = '@' || h.handle
      group by r.payload->>'tier'
      order by max(r.ts) desc
      limit 1
    ) latest on true
    where h.handle ~ '^[A-Za-z0-9_]{1,15}$'
      and coalesce(agg.votes, 0) > 0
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
  -- scalar subqueries, NOT a full-join coalesce: a filtered arm yields ZERO
  -- rows, so the full-join form returned multiple rows and the scalar-json
  -- function silently picked whichever row the planner served first (the
  -- dkey miss) — the 2-arm original survived on row-order luck alone.
  select coalesce(
    (select u.p from uid_arm u),
    (select hh.p from handle_arm hh),
    (select d.p from dkey_arm d)
  );
$$;

comment on function public.donor_page(text) is
  'Pumper profile for THREE namespaces: email-dkey, pseudonymous anon# uid, opted-in @handle; uid/handle arms aggregate live off the ledger, handle arm claims only keys with at least one vote.';

-- donor_receipts: same three namespaces for the history table feed.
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
       or (regexp_replace(p_key, '^@', '') ~ '^[A-Za-z0-9_]{1,15}$'
           and r.kind = 'vote'
           and r.payload->>'name' = '@' || regexp_replace(p_key, '^@', ''))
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
  'History feed for all three profile namespaces; handle rows are opted-in public votes with real amounts.';

notify pgrst, 'reload schema';
