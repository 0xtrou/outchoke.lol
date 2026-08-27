-- Chart buckets speak POWER (2026-08-27 power economy, credit x10).
--
-- The 'usd' series folded raw payload.amountCents (legacy cents-scale) into
-- chart_buckets.s and lib/candlestore.ts rendered s/100 — old USD display.
-- The rest of the app now speaks PWR = stored/10, so the candles were the
-- outlier: every Y value read 10x too small.
--
-- Fix at the fold: 'usd'-series bucket sums convert to POWER at aggregation
-- time (sum(amountCents) / 10, rounding legacy odd-cent rows like
-- toPower()'s Math.round does). 'taps' series is a choke count — untouched.
-- lib/candlestore.ts passes s straight through after this migration.
--
-- Existing rows rewrite ONCE in this same transaction. The xact-scoped
-- advisory lock (same key agg_buckets_job holds) keeps the 5s cron job out
-- of the window: no old-scale row can be re-folded mid-rewrite, and no
-- rewrite can race a live fold.

create or replace function public.agg_buckets_job(p_limit bigint default 5000)
returns json
language plpgsql volatile set search_path = public as $$
declare
  v_cp bigint; v_max bigint;
begin
  if not pg_try_advisory_lock(hashtext('outchoke:buckets')) then
    return json_build_object('job','buckets','skipped',true,'reason','locked');
  end if;

  begin
    select coalesce((select last_seq from agg_checkpoints where job='buckets'), 0) into v_cp;
    select coalesce((select max(seq) from receipts), 0) into v_max;
    v_max := least(v_max, v_cp + p_limit);

    if v_max > v_cp then
      insert into chart_buckets (tf, series, project_id, bucket, s, n)
      select t.tf, t.series, t.project_id, t.bucket,
        case when t.series='usd'
             then round(coalesce(sum((r.payload->>'amountCents')::bigint), 0)::numeric / 10)::bigint
             else coalesce(sum(coalesce((r.payload->>'n')::int,1)),0)::bigint
        end,
        count(r.seq)
      from (
        select distinct tfv.tf, sr.series, r0.project_id,
               (extract(epoch from r0.ts)::bigint / tfv.tf) * tfv.tf as bucket
        from receipts r0
        cross join (values (60),(900),(3600),(86400)) as tfv(tf)
        cross join (values ('usd'),('taps')) as sr(series)
        where r0.seq > v_cp and r0.seq <= v_max
          and ((sr.series='usd' and r0.kind='vote') or (sr.series='taps' and r0.kind='choke'))
      ) t
      join receipts r on r.project_id = t.project_id
        and r.kind = case when t.series='usd' then 'vote' else 'choke' end
        and (extract(epoch from r.ts)::bigint / t.tf) * t.tf = t.bucket
      group by t.tf, t.series, t.project_id, t.bucket
      on conflict (tf, series, project_id, bucket) do update set s = excluded.s, n = excluded.n;

      perform checkpoint_set('buckets', v_max);
    end if;
  exception when others then
    perform pg_advisory_unlock(hashtext('outchoke:buckets'));
    raise;
  end;

  perform pg_advisory_unlock(hashtext('outchoke:buckets'));
  return json_build_object('job','buckets','from',v_cp,'folded_to',v_max);
end;
$$;

select pg_advisory_xact_lock(hashtext('outchoke:buckets'));

update chart_buckets
set s = round(s / 10.0)::bigint
where series = 'usd';

comment on column public.chart_buckets.s is
  'Series sum per bucket. usd-series rows carry POWER (legacy cents / 10)
since 20260829000003; taps rows carry choke counts.';
