-- Day-digest hot path: day_digest() + project_day_digest() filter receipts by
-- (kind, ts window) with no leading project_id — the fold/history indexes all
-- lead with project_id, so archive reads degrade to seq scans as the ledger
-- grows. Partial index: only msg-bearing pump/choke rows are ever read by the
-- digests; keeps it tiny regardless of ledger size.

create index if not exists idx_receipts_digest
  on public.receipts (kind, ts)
  where kind in ('vote', 'choke');
