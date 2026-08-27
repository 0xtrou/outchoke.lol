begin;
truncate table public.receipts, public.events, public.projects,
  public.donors, public.project_stats, public.chart_buckets,
  public.agg_checkpoints, public.viewers, public.rate_limits,
  public.choke_challenges, public.choke_proofs, public.choke_cooldowns,
  public.auth_debug, public.consent_log;
commit;
