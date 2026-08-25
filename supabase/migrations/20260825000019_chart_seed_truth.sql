-- Chart truth, take 2: seed receipts are REAL rows carrying bulk n
-- (vote n=42/$6942¢, choke n=1337) — the aggregator excluded them from
-- chart_buckets (`payload->>'seed' is null`), so cumulative $/choke walks
-- diverged hard from board totals wherever seeds exist.
--
-- 1) agg_buckets_job folds ALL receipts — seeds included. Buckets stay
--    full-truth recomputes, idempotent under replay (unchanged contract).
-- 2) Reverts chart_series / chart_series_system to the plain bucket reads
--    (the 00000015 baseline-anchor variant is obsolete: stats − Σreceipts
--    is zero everywhere once seeds fold like any other receipt).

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
        coalesce(sum(case when t.series='usd' then (r.payload->>'amountCents')::bigint
                          else coalesce((r.payload->>'n')::int,1) end),0),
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


create or replace function public.chart_series(
  p_project text, p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  select b.bucket, b.s, b.n
  from chart_buckets b
  where b.tf = p_tf and b.series = p_series and b.project_id = p_project
    and b.bucket >= p_since_bucket
  order by b.bucket asc
$$;


create or replace function public.chart_series_system(
  p_series text, p_tf int, p_since_bucket bigint default 0
)
returns table (bucket bigint, s bigint, n bigint)
language sql stable set search_path = public as $$
  select b.bucket, sum(b.s)::bigint, sum(b.n)::bigint
  from chart_buckets b
  where b.tf = p_tf and b.series = p_series and b.bucket >= p_since_bucket
  group by b.bucket
  order by b.bucket asc
$$;
