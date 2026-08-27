-- MY PROJECTS: session-owned listings for the /projects console page.
-- A listing belongs to the X identity that minted its 'submit' receipt
-- (payload.twId = X sub, stamped server-side — same namespace the account
-- history keys on). Reads fold live counts off project_stats so the owner
-- sees power/pumps per listing without touching public projections.

create or replace function public.my_projects(
  p_sub text, p_page int default 1, p_per int default 10
) returns json
language sql stable security definer set search_path = public as $$
  with mine as (
    select r.seq as rid,
           (extract(epoch from r.ts) * 1000)::bigint as ts,
           p.id, p.name, p.domain, p.tagline, p.emoji,
           coalesce(ps.usd_cents, 0)::bigint as usd_cents,
           coalesce(ps.votes, 0)::bigint    as votes,
           coalesce(ps.chokes, 0)::bigint   as chokes,
           coalesce(ps.views, 0)::bigint    as views
    from receipts r
    join projects p on p.id = r.project_id
    left join project_stats ps on ps.project_id = p.id
    where r.kind = 'submit'
      and r.payload->>'twId' = p_sub
  ),
  total as (select count(*)::int as n from mine)
  select json_build_object(
    'total', (select n from total),
    'pages', greatest(1, ceil((select n from total)::numeric / greatest(p_per, 1))::int),
    'page', least(greatest(p_page, 1), greatest(1, ceil((select n from total)::numeric / greatest(p_per, 1))::int)),
    'rows', coalesce((
      select json_agg(json_build_object(
        'rid', rid, 'ts', ts,
        'id', id, 'name', name, 'domain', domain,
        'tagline', tagline, 'icon', emoji,
        'usdCents', usd_cents, 'votes', votes,
        'chokes', chokes, 'views', views))
      from (
        select * from mine
        order by ts desc, rid desc
        limit least(greatest(p_per, 1), 50)
        offset (greatest(p_page, 1) - 1) * greatest(p_per, 1)
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.my_projects(text, int, int) is
  'Session-owned listings page: projects joined to their submit receipt (twId = X sub, server-stamped) with live stats folded in. Private to the account; never exposed to anon.';

revoke execute on function public.my_projects(text, int, int) from anon, authenticated;
