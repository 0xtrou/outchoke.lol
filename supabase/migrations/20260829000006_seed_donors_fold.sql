-- /u pumper ranks showed its empty state forever: the `donors` projection only
-- fills from real spend_power upserts, and the 18 seed hands in seed.sql never
-- folded into it. Fold them now (idempotent), teach purge_seeds() to sweep
-- them again pre-launch, and keep seed.sql in step.

insert into public.donors as dn (donor_key, display, handle, total_cents, votes, last_tier, last_ts)
select v.payload->>'dkey',
       v.payload->>'donor',
       '',
       (v.payload->>'amountCents')::bigint,
       (v.payload->>'n')::bigint,
       coalesce(v.payload->>'tier', ''),
       now()
from (
  select payload from public.receipts
  where kind = 'vote' and payload->>'seed' = 'true' and payload->>'dkey' like 'seed:hands:%'
  order by seq asc
) v
on conflict (donor_key) do nothing;

create or replace function public.purge_seeds()
returns json
language plpgsql volatile set search_path = public as $$
declare v_receipts bigint; v_projects bigint; v_donors bigint;
begin
  delete from receipts where payload->>'seed' = 'true'
     or project_id in (select id from projects where is_seed);
  get diagnostics v_receipts = row_count;
  delete from projects where is_seed;
  get diagnostics v_projects = row_count;
  delete from donors where donor_key like 'seed:%';
  get diagnostics v_donors = row_count;
  delete from agg_checkpoints;
  return json_build_object('receipts', v_receipts, 'projects', v_projects, 'donors', v_donors);
end;
$$;
