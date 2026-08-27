-- DETAILS-PAGE LISTING ROWS: /details history tables must show a project's
-- own listing receipt so submissions are verifiable next to pumps/chokes
-- (user ask). Identity stays show-gated via the choke cascade (uid/anon).

create or replace function public.project_history(
  p_project text, p_page int default 1, p_per int default 10
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.ts,
      r.payload->>'dkey' as dkey,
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
        'who', who, 'dkey', coalesce(dkey, ''), 'tier', coalesce(tier, ''),
        'amountCents', cents, 'msg', coalesce(msg, ''), 'rating', rating))
      from (
        select * from hist
        order by ts desc, seq desc
        limit p_per offset (greatest(p_page, 1) - 1) * p_per
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.project_history(text, int, int) is
  'Whitelisted rows across vote/choke/submit with the show-gated who label.';
