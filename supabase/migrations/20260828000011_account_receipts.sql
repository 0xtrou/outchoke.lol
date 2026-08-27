-- ACCOUNT RECEIPTS: the console's "account history" feed. Extends the
-- pumper-history contract to a SESSION-OWNED view: every action receipt the
-- signed-in identity ever minted — pumps (vote), chokes, listings (submit) —
-- INCLUDING rows minted anonymously (no show-gating: you may always read
-- your own ledger). Onramp receipts (pack/grant) are deliberately excluded —
-- those live in the wallet credit history.

create index if not exists idx_receipts_twid
  on public.receipts ((payload->>'twId'), seq)
  where kind in ('choke', 'submit');

create or replace function public.account_receipts(
  p_sub text, p_page int default 1, p_per int default 20, p_q text default ''
) returns json
language sql stable set search_path = public as $$
  with hist as (
    select r.seq, r.kind, r.project_id, r.ts,
      coalesce(r.payload->>'tier', '') as tier,
      coalesce((r.payload->>'amountCents')::bigint, 0) as cents,
      coalesce(r.payload->>'msg', '') as msg,
      coalesce((r.payload->>'rating')::int, 0) as rating,
      coalesce(r.payload->>'uid', '') as uid
    from receipts r
    where (
            (r.kind = 'vote' and r.payload->>'sub' = p_sub)
         or (r.kind in ('choke','submit') and r.payload->>'twId' = p_sub)
          )
      and (
        coalesce(p_q, '') = ''
        or r.project_id ilike '%' || p_q || '%'
        or coalesce(r.payload->>'msg','') ilike '%' || p_q || '%'
        or coalesce(r.payload->>'tier','') ilike '%' || p_q || '%'
        or r.seq::text = p_q
        or r.kind ilike '%' || p_q || '%'
      )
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
        'tier', tier, 'amountCents', cents,
        'msg', msg, 'rating', rating, 'uid', uid))
      from (
        select * from hist
        order by ts desc, seq desc
        limit least(greatest(p_per, 1), 50)
        offset (greatest(p_page, 1) - 1) * greatest(p_per, 1)
      ) slice
    ), '[]'::json)
  );
$$;

comment on function public.account_receipts(text, int, int, text) is
  'Session-owned account history across namespaces: pump receipts key on payload.sub, choke/listing receipts on payload.twId (= X user id). Whitelist projection only — no checkout ids, proofs, ip_hash.';

revoke execute on function public.account_receipts(text, int, int, text) from anon, authenticated;
