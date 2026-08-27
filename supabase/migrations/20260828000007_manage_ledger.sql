-- Manage console: filtered/searchable own-ledger + single-row lookup for
-- per-receipt PDFs. Whole-body rewrites of power_ledger_* are safe here —
-- these functions shipped once (this refactor) with no out-of-band surgical
-- fixes layered on top (ARHICTECTURE §6 hazard does not apply).

create or replace function public.power_ledger(
  p_sub text, p_page int default 1, p_per int default 20,
  p_flow text default 'all', p_q text default ''
)
returns table (
  rid bigint, kind text, project_id text, ts timestamptz,
  power bigint, flow text, label text, msg text, who text
)
language sql stable set search_path = public as $$
  select r.seq,
         r.kind,
         r.project_id,
         r.ts,
         coalesce((r.payload->>'power')::bigint, (r.payload->>'amountCents')::bigint, 0),
         case when r.kind = 'vote' then 'out' else 'in' end,
         coalesce(r.payload->>'tier', ''),
         coalesce(r.payload->>'msg', ''),
         coalesce(r.payload->>'name',
                  case when r.payload->>'uid' is not null then r.payload->>'uid' else '' end)
  from receipts r
  where (
          (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
       or (r.kind = 'vote' and r.payload->>'sub' = p_sub)
        )
    and (
          p_flow = 'all'
       or (p_flow = 'in'  and r.kind in ('pack','grant'))
       or (p_flow = 'out' and r.kind = 'vote')
        )
    and (
          coalesce(p_q, '') = ''
       or r.project_id ilike '%' || p_q || '%'
       or coalesce(r.payload->>'msg','') ilike '%' || p_q || '%'
       or coalesce(r.payload->>'tier','') ilike '%' || p_q || '%'
       or r.seq::text = p_q
       or r.kind ilike '%' || p_q || '%'
        )
  order by r.seq desc
  limit least(greatest(p_per, 1), 100)
  offset greatest(p_page - 1, 0) * least(greatest(p_per, 1), 100);
$$;

create or replace function public.power_ledger_count(
  p_sub text, p_flow text default 'all', p_q text default ''
)
returns bigint
language sql stable set search_path = public as $$
  select count(*)
  from receipts r
  where (
          (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
       or (r.kind = 'vote' and r.payload->>'sub' = p_sub)
        )
    and (
          p_flow = 'all'
       or (p_flow = 'in'  and r.kind in ('pack','grant'))
       or (p_flow = 'out' and r.kind = 'vote')
        )
    and (
          coalesce(p_q, '') = ''
       or r.project_id ilike '%' || p_q || '%'
       or coalesce(r.payload->>'msg','') ilike '%' || p_q || '%'
       or coalesce(r.payload->>'tier','') ilike '%' || p_q || '%'
       or r.seq::text = p_q
       or r.kind ilike '%' || p_q || '%'
        );
$$;

-- Session-owned single row — the per-receipt PDF endpoint resolves through
-- this so no other account's rows are ever reachable.
create or replace function public.power_ledger_row(
  p_sub text, p_rid bigint
)
returns table (
  rid bigint, kind text, project_id text, ts timestamptz,
  power bigint, flow text, label text, msg text, who text,
  paid_cents bigint, checkout_id text
)
language sql stable set search_path = public as $$
  select r.seq,
         r.kind,
         r.project_id,
         r.ts,
         coalesce((r.payload->>'power')::bigint, (r.payload->>'amountCents')::bigint, 0),
         case when r.kind = 'vote' then 'out' else 'in' end,
         coalesce(r.payload->>'tier', ''),
         coalesce(r.payload->>'msg', ''),
         coalesce(r.payload->>'name',
                  case when r.payload->>'uid' is not null then r.payload->>'uid' else '' end),
         coalesce((r.payload->>'paidCents')::bigint, 0),
         coalesce(r.payload->>'id', '')
  from receipts r
  where r.seq = p_rid
    and (
      (r.kind in ('pack','grant') and r.payload->>'sub' = p_sub)
      or (r.kind = 'vote' and r.payload->>'sub' = p_sub)
    )
  limit 1;
$$;
