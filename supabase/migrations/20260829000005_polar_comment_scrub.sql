-- Polar rail retired 2026-08-28 (merchant account rejected); live rail is
-- MoonPay Commerce. This migration only refreshes the in-DB comment on the
-- grant function — no behavior change.

comment on function public.grant_pack_power(text, text, bigint, bigint) is
'MoonPay Commerce webhook side of a power purchase: idempotent on charge id.';
