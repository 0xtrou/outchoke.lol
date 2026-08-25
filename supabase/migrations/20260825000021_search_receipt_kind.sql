-- receipts_kind_check didn't know about kind='search' (search→click metric).
-- Widen the allowlist; record_interaction then accepts it like any other.

alter table receipts drop constraint if exists receipts_kind_check;
alter table receipts add constraint receipts_kind_check
  check (kind = ANY (ARRAY['vote'::text, 'choke'::text, 'view'::text, 'link'::text, 'pump'::text, 'search'::text]));
