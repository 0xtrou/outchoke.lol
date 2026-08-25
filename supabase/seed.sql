-- Day-one board seed. DATA ONLY (schema lives in migrations/).
-- Every seeded project: is_seed=true. Every seeded receipt: payload.seed="true".
-- purge_seeds() strips both before production launch.
-- Idempotent: conflict guards on natural keys.

insert into public.projects (id, name, domain, tagline, emoji, house, is_seed, created_at) values
  ('outchoke.lol','OUTCHOKE','outchoke.lol','the house. ranks the wave. dethrone us.','🫳',true,true,to_timestamp(0)),
  ('outbid.lol','OUTBID','outbid.lol','the OG. $100k in 48h. we all live in its shadow.','🏁',false,true,to_timestamp(1)),
  ('outrank.lol','OUTRANK','outrank.lol','rank things. get ranked. profit?','📈',false,true,to_timestamp(2)),
  ('mapbid.lol','MAPBID','mapbid.lol','maps, but make it bidding. country #1 for $1.','🗺️',false,true,to_timestamp(3)),
  ('outbit.lol','OUTBIT','outbit.lol','bits in. bits out. it''s only bits.','🧮',false,true,to_timestamp(4)),
  ('uprank.lol','UPRANK','uprank.lol','uprank? in this economy?','🆙',false,true,to_timestamp(5)),
  ('topapp.lol','TOPAPP','topapp.lol','apps compete. apps cry.','🏆',false,true,to_timestamp(6)),
  ('lastspot.lol','LASTSPOT','lastspot.lol','pay to not be last. dignity sold separately.','🪦',false,true,to_timestamp(7)),
  ('biddirectory.lol','BIDDIR','biddirectory.lol','a directory. with bids. obviously.','📇',false,true,to_timestamp(8)),
  ('winbid.lol','WINBID','winbid.lol','everyone''s a winner. some more than others.','🏅',false,true,to_timestamp(9)),
  ('instabid.lol','INSTABID','instabid.lol','bid now. regret later.','⚡',false,true,to_timestamp(10)),
  ('overbid.lol','OVERBID','overbid.lol','the one that goes too far. every time.','💸',false,true,to_timestamp(11)),
  ('bidwall.lol','BIDWALL','bidwall.lol','a wall of bids. what did you expect.','🧱',false,true,to_timestamp(12)),
  ('outoutbid.lol','OUTOUTBID','outoutbid.lol','the clone of the clone of the clone.','🔁',false,true,to_timestamp(13)),
  ('lolrouter.lol','LOLROUTER','lolrouter.lol','routing the wave. live prices.','🧭',false,true,to_timestamp(14)),
  ('outbidstats.lol','BIDSTATS','outbidstats.lol','counting other people''s money.','📊',false,true,to_timestamp(15)),
  ('thefinalboss.lol','FINALBOSS','thefinalboss.lol','you bid until you can''t.','👾',false,true,to_timestamp(16))
on conflict (id) do nothing;

-- House baseline: one synthetic receipt per metric kind; n carries
-- multiplicity so aggregates match the original day-one numbers exactly.
insert into public.receipts (kind, project_id, payload)
select 'vote', 'outchoke.lol',
       jsonb_build_object('seed', true, 'id', 'seed:outchoke', 'amountCents', 6942, 'n', 42, 'tier', 'king')
where not exists (select 1 from public.receipts where payload->>'id' = 'seed:outchoke');

insert into public.receipts (kind, project_id, payload)
select v.kind, 'outchoke.lol', v.payload
from (values
  ('choke', jsonb_build_object('seed', true, 'proof', 'seed:choke', 'n', 1337)),
  ('view',  jsonb_build_object('seed', true, 'dk',    'seed:view',  'n', 4200)),
  ('link',  jsonb_build_object('seed', true, 'n', 69)),
  ('pump',  jsonb_build_object('seed', true, 'n', 42))
) as v(kind, payload)
where not exists (
  select 1 from public.receipts r
  where r.project_id = 'outchoke.lol' and r.kind = v.kind and r.payload->>'seed' = 'true'
);
