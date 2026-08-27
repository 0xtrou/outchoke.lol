-- VISIT ATTRIBUTION — first-party UTM/referrer beacon.
-- New receipt kind 'visit': one row per pageview session-bucket carrying
-- {path, rh (ref host), us/um/uc/ut (utm_source/medium/campaign/term), dk}.
-- Fits the architecture rule: any new state = a receipt kind, never a
-- side-channel store. Visits deliberately do NOT enter the SSE events
-- fan-out (no interaction_events insert) — they're quiet ledger rows.
-- Retention: soft-kinds incl. 'visit' are pruned at 90d by the janitor.

do $$
declare c text;
begin
  -- inline CHECK got an auto name at create time; find it, don't guess it
  select conname into c
    from pg_constraint
    where conrelid = 'public.receipts'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%'
    limit 1;
  if c is not null then
    execute format('alter table public.receipts drop constraint %I', c);
  end if;
end $$;

alter table public.receipts
  add constraint receipts_kind_check
  check (kind in ('vote', 'choke', 'view', 'link', 'pump', 'search', 'visit'));

create index if not exists idx_receipts_visit_ts
  on public.receipts (ts desc) where kind = 'visit';

-- idempotent beacons: dk = "{sid}:{path}:{30min bucket}"
create unique index if not exists uniq_visit_dedupe
  on public.receipts ((payload->>'dk'))
  where kind = 'visit' and payload->>'dk' is not null;

create or replace function public.record_visit(
  p_project text, p_path text, p_rh text,
  p_us text, p_um text, p_uc text, p_ut text,
  p_dk text, p_ip_hash text
)
returns boolean
language plpgsql volatile set search_path = public as $$
begin
  if coalesce(p_path, '') = '' or length(p_path) > 200 then return false; end if;
  insert into receipts (kind, project_id, ip_hash, payload, ts)
  values (
    'visit',
    case when coalesce(p_project,'') in ('', 'site') or length(p_project) > 120 then 'site' else left(p_project,120) end,
    coalesce(p_ip_hash, ''),
    jsonb_build_object(
      'path', left(p_path, 200),
      'rh', left(coalesce(p_rh,''), 100),
      'us', left(coalesce(p_us,''), 64),
      'um', left(coalesce(p_um,''), 64),
      'uc', left(coalesce(p_uc,''), 64),
      'ut', left(coalesce(p_ut,''), 64),
      'n', 1,
      'dk', nullif(left(coalesce(p_dk,''), 200), '')
    ),
    now()
  )
  on conflict ((payload->>'dk')) where kind = 'visit' and payload->>'dk' is not null
  do nothing;
  return true;
end;
$$;

-- Source rollup for the stats surface: utm wins over ref-host over direct.
create or replace function public.visit_sources(p_days int default 7)
returns table (src text, n bigint)
language sql stable set search_path = public as $$
  select t.label as src, count(*)::bigint as n
  from (
    select case
      when coalesce(nullif(r.payload->>'us',''),'') <> '' then 'utm:' || (r.payload->>'us')
      when coalesce(nullif(r.payload->>'rh',''),'') <> '' then 'ref:' || (r.payload->>'rh')
      else 'direct'
    end as label
    from receipts r
    where r.kind = 'visit'
      and r.ts > now() - make_interval(days => greatest(coalesce(p_days,7),1))
  ) t
  group by t.label
  order by n desc
  limit 12;
$$;

comment on function public.visit_sources(int) is
  'Traffic-source breakdown for /stats — utm:<source> / ref:<host> / direct.';
