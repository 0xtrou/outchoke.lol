-- Score speaks POWER (2026-09-02).
--
-- The engagement score multiplied only counts: chokes*3 + views + links +
-- pumps — money never entered it, in any scale. The scoreboard's money term
-- is POWER, so the score now carries it: POWER (stored usd_cents / 10,
-- rounded like toPower()) + chokes*3 + views + links + pumps. Every client
-- surface (board fold tiebreak, stage/details score tiles, OG twin, embed
-- SVG) ships the same formula in this change.
--
-- Rank ORDER is untouched at the top: total pumped still dominates; the new
-- score only replaces the old tiebreak expression (and now agrees with it).
--
-- Read-time division keeps the storage rule intact: project_stats.usd_cents
-- stays legacy cents-scale; POWER exists only in this projection.

create or replace function public.board_v3(p_limit int default 96)
returns table (
  id text, name text, domain text, tagline text, emoji text,
  house boolean, is_seed boolean,
  created_epoch bigint,
  usd_cents bigint, votes bigint, chokes bigint, views bigint,
  link_clicks bigint, pump_opens bigint, searches bigint, ref_cents bigint,
  engagement_score bigint,
  rank bigint,
  ld_who text, ld_amount_cents bigint, ld_tier text, ld_ts bigint,
  ld_rid bigint
)
language sql stable set search_path = public as $$
  with ranked as (
    select p.id, p.name, p.domain, p.tagline, p.emoji, p.house, p.is_seed,
      (extract(epoch from p.created_at)*1000)::bigint as created_epoch,
      coalesce(s.usd_cents,0) as usd, coalesce(s.votes,0) as votes,
      coalesce(s.chokes,0) as chokes, coalesce(s.views,0) as views,
      coalesce(s.link_clicks,0) as links, coalesce(s.pump_opens,0) as pumps,
      coalesce(s.searches,0) as searches,
      coalesce(s.ref_cents,0) as refc,
      (round(coalesce(s.usd_cents,0) / 10.0)::bigint + coalesce(s.chokes,0)*3
        + coalesce(s.views,0) + coalesce(s.link_clicks,0)
        + coalesce(s.pump_opens,0))::bigint as es,
      row_number() over (order by coalesce(s.usd_cents,0) desc,
        round(coalesce(s.usd_cents,0) / 10.0)::bigint + coalesce(s.chokes,0)*3
          + coalesce(s.views,0) + coalesce(s.link_clicks,0)
          + coalesce(s.pump_opens,0) desc,
        p.created_at asc)::bigint as rk,
      ld.who, ld.cents, ld.tier, ld.ts, ld.rid
    from projects p
    left join project_stats s on s.project_id = p.id
    left join lateral (
      select public.receipt_vote_who(r.payload) as who,
             (r.payload->>'amountCents')::bigint as cents, r.payload->>'tier' as tier,
             (extract(epoch from r.ts)*1000)::bigint as ts, r.seq as rid
      from receipts r
      where r.kind='vote' and r.project_id = p.id
      order by r.seq desc limit 1
    ) ld on true
  )
  select id, name, domain, tagline, emoji, house, is_seed,
    created_epoch, usd, votes, chokes, views, links, pumps, searches, refc, es, rk,
    who, cents, tier, ts, rid
  from ranked order by rk asc limit p_limit;
$$;

comment on function public.board_v3(int) is
  'Board projection. 20260902000004: engagement_score = POWER (usd_cents/10) + chokes*3 + views + links + pumps — same formula as every client score surface; rank order still money-first.';

notify pgrst, 'reload schema';
