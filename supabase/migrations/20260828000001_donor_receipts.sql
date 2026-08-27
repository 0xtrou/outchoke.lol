-- /u/:key RECEIPT HISTORY — same whitelisted row shape as project_history,
-- filtered to one donor (dkey = sha256(email)[0:24], voted receipts only:
-- chokes/submits ride separate identity namespaces and never join here).
-- Feeds the pumper-page history table (msg + rating + pager) without
-- touching raw payloads, checkout ids or proofs.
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
    where r.kind = 'vote' and r.payload->>'dkey' = p_key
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
  'Pumper-page history: whitelist-only vote receipts for one dkey, newest-first, paginated.';
