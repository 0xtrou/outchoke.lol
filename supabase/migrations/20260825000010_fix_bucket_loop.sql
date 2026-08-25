-- Fix: FOR-record over a dynamically-created temp table has an
-- indeterminate tuple structure → declare it explicitly.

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
        and r.payload->>'seed' is null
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
