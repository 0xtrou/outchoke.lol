-- pool-only messaging: prompts resolve by id. get_random_prompt now returns
-- (id, txt); get_prompt_text(p_id, p_kind) is the server-side resolver used by
-- checkout/choke to turn a client-submitted promptId into receipt text.
-- Return type changed → drop before replace (42P13 otherwise).
drop function if exists public.get_random_prompt(text);

create or replace function public.get_random_prompt(p_kind text)
returns table (id bigint, txt text)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.text
  from public.prompt_messages m
  where left(lower(coalesce(p_kind, '')), 8) = m.kind
    and m.kind in ('pump','choke')
  order by random()
  limit 20;
$$;

create or replace function public.get_prompt_text(p_id bigint, p_kind text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.text
  from public.prompt_messages m
  where m.id = p_id
    and left(lower(coalesce(p_kind, '')), 8) = m.kind
    and m.kind in ('pump','choke')
  limit 1;
$$;

notify pgrst, 'reload schema';
