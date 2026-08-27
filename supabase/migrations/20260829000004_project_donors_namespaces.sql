-- project_donors: three-namespace pumper keying.
--
-- spend_power (the auth-era pump writer) stamps payload.uid (anon#xxxxxx) or
-- payload.name (@handle) and NEVER payload.dkey — the old dkey-gated agg made
-- every auth-era pump invisible: details-page top pumpers showed only legacy
-- email-era + seed rows, and went fully empty on auth-era-only projects
-- (gumpbox.com: 5 pumps / $140 in, 0 rows out).
--
-- Key = first non-empty of dkey (legacy) → uid (pseudonymous) → @handle
-- (opted-in), mirroring donor_page's three arms. anon/handle namespaces
-- surface the key itself as who (anon stays anon — opt-in per action), legacy
-- keeps the latest-opted-in-name cascade. The returned dkey doubles as the
-- /u page key for all three namespaces (clients encodeURIComponent the anon#
-- form; lib/anon.ts already does).

create or replace function public.project_donors(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with keyed as (
    select r.seq, r.ts, r.payload,
      coalesce(
        nullif(r.payload->>'dkey', ''),
        nullif(r.payload->>'uid', ''),
        case when r.payload->>'name' ~ '^@[A-Za-z0-9_]{1,15}$'
             then r.payload->>'name' end
      ) as dkey
    from receipts r
    where r.kind = 'vote' and r.project_id = p_project
  ),
  agg as (
    select k.dkey,
      sum((k.payload->>'amountCents')::bigint) as cents,
      sum(coalesce((k.payload->>'n')::int, 1)) as votes,
      max(k.payload->>'tier') as tier,
      count(*) as donations,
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
      a.dkey, a.who, a.cents, a.votes, a.tier, a.donations, a.last_ts
    from agg a order by cents desc, last_ts asc
  ),
  total as (select count(*)::int as n from ranked)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / p_per)::int),
    'page', p_page,
    'rows', coalesce((
      select json_agg(json_build_object(
        'rank', rk, 'dkey', dkey, 'who', who,
        'totalCents', cents, 'votes', votes, 'tier', tier,
        'donations', donations,
        'lastTs', (extract(epoch from last_ts)*1000)::bigint))
      from (
        select * from ranked
        order by rk asc
        limit p_per offset (greatest(p_page,1)-1)*p_per
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.project_donors(text, int, int) is
  'Per-project top pumpers keyed across all three identity namespaces (legacy dkey, anon# uid, @handle); who follows receipt_vote_who semantics, anon stays anon.';
