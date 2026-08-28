-- Console: expose the payment checkout reference on the session-owned row so
-- paid transactions can link to the processor's own hosted invoice view.
drop function if exists public.power_ledger_row(text, bigint);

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
