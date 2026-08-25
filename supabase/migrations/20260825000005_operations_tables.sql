
create or replace function public.latest_event_id()
returns bigint
language sql stable set search_path = public as $$
  select coalesce(max(id), 0) from events;
$$;
