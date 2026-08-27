-- Per-project rating aggregate, READ-TIME over the ledger (no new
-- projection columns — avoids another agg_stats_job rewrite; the details
-- page is ISR'd so the scan is amortized by the CDN anyway).
create or replace function public.project_ratings(p_project text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'n', coalesce(count(*), 0),
    'avg', case when count(*) > 0
      then round(avg((r.payload->>'rating')::int)::numeric, 2)
      else 0 end
  )::json
  from receipts r
  where r.project_id = p_project
    and r.kind in ('vote', 'choke')
    and (r.payload->>'rating')::int between 1 and 5
$$;

comment on function public.project_ratings(text) is
  'Average + count of real user ratings (payload.rating 1..5) across pump+choke receipts.';
