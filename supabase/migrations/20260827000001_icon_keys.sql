-- Icon-only UI policy: projects.emoji stores an icon KEY (lib/icons.ts
-- ProjectIconKey), never a pictographic glyph. One-time backfill + default.
-- RPC signatures keep the p_emoji argument name for compatibility.

update public.projects set emoji = 'package'
where emoji not in (
  'hand','flag','chart','map','brain','trophy','archive','medal',
  'sparkles','badge-dollar','landmark','rotate','gamepad',
  'crown','diamond','rocket','banana','wand','wrench','package'
);

alter table public.projects alter column emoji set default 'package';
