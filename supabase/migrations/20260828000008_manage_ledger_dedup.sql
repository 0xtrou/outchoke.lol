-- Drop pre-filter overload signatures so RPC resolution is unambiguous.
drop function if exists public.power_ledger(text, int, int);
drop function if exists public.power_ledger_count(text);
