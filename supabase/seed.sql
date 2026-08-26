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

-- ── Pumper-rank layout seeds: 18 synthetic hands so /u has podium, rows
--    and pagination to test against. Same lifecycle as every other seed:
--    payload.seed='true', idempotent by payload->>'id', swept by
--    purge_seeds() before launch. Spread across real projects on purpose —
--    the donors projection folds whatever the receipts say.
insert into public.receipts (kind, project_id, payload)
select v.kind, v.project_id, v.payload
from (values
  ('vote','thefinalboss.lol', jsonb_build_object('seed',true,'id','seed:hands:01','amountCents',50000,'n',9,'tier','whale','dkey','seed:hands:01','donor','anon (g***@gmail.com)','name','gigaHands')),
  ('vote','outrank.lol',      jsonb_build_object('seed',true,'id','seed:hands:02','amountCents',50000,'n',7,'tier','whale','dkey','seed:hands:02','donor','anon (l***@gmail.com)','name','liquidNoah')),
  ('vote','topapp.lol',       jsonb_build_object('seed',true,'id','seed:hands:03','amountCents',10000,'n',5,'tier','king','dkey','seed:hands:03','donor','anon (c***@gmail.com)','name','copeLord')),
  ('vote','biddirectory.lol', jsonb_build_object('seed',true,'id','seed:hands:04','amountCents',10000,'n',4,'tier','king','dkey','seed:hands:04','donor','anon (d***@gmail.com)','name','dexOrDie')),
  ('vote','lolrouter.lol',    jsonb_build_object('seed',true,'id','seed:hands:05','amountCents',10000,'n',3,'tier','king','dkey','seed:hands:05','donor','anon (a***@gmail.com)','name','auntCarol420')),
  ('vote','mapbid.lol',       jsonb_build_object('seed',true,'id','seed:hands:06','amountCents',2500,'n',3,'tier','moon','dkey','seed:hands:06','donor','anon (j***@gmail.com)','name','jeffFromAccounting')),
  ('vote','bidwall.lol',      jsonb_build_object('seed',true,'id','seed:hands:07','amountCents',2500,'n',2,'tier','moon','dkey','seed:hands:07','donor','anon (m***@gmail.com)','name','midmaxxing')),
  ('vote','lastspot.lol',     jsonb_build_object('seed',true,'id','seed:hands:08','amountCents',1000,'n',2,'tier','ice','dkey','seed:hands:08','donor','anon (r***@gmail.com)','name','rentMoneyEnjoyer')),
  ('vote','outbit.lol',       jsonb_build_object('seed',true,'id','seed:hands:09','amountCents',1000,'n',2,'tier','ice','dkey','seed:hands:09','donor','anon (f***@gmail.com)','name','fomoFreddy')),
  ('vote','outchoke.lol',     jsonb_build_object('seed',true,'id','seed:hands:10','amountCents',1000,'n',1,'tier','ice','dkey','seed:hands:10','donor','anon (t***@gmail.com)','name','chartGremlin')),
  ('vote','outrank.lol',      jsonb_build_object('seed',true,'id','seed:hands:11','amountCents',300,'n',1,'tier','fire','dkey','seed:hands:11','donor','anon (b***@gmail.com)','name','bagHolderBob')),
  ('vote','topapp.lol',       jsonb_build_object('seed',true,'id','seed:hands:12','amountCents',300,'n',1,'tier','fire','dkey','seed:hands:12','donor','anon (u***@gmail.com)','name','turboAutist')),
  ('vote','biddirectory.lol', jsonb_build_object('seed',true,'id','seed:hands:13','amountCents',300,'n',1,'tier','fire','dkey','seed:hands:13','donor','anon (w***@gmail.com)','name','chillWhale39')),
  ('vote','lolrouter.lol',    jsonb_build_object('seed',true,'id','seed:hands:14','amountCents',300,'n',1,'tier','fire','dkey','seed:hands:14','donor','anon (p***@gmail.com)','name','paperHandPete')),
  ('vote','mapbid.lol',       jsonb_build_object('seed',true,'id','seed:hands:15','amountCents',100,'n',1,'tier','spice','dkey','seed:hands:15','donor','anon (s***@gmail.com)','name','degenDiane')),
  ('vote','bidwall.lol',      jsonb_build_object('seed',true,'id','seed:hands:16','amountCents',100,'n',1,'tier','spice','dkey','seed:hands:16','donor','anon (y***@gmail.com)','name','yieldYak')),
  ('vote','lastspot.lol',     jsonb_build_object('seed',true,'id','seed:hands:17','amountCents',100,'n',1,'tier','spice','dkey','seed:hands:17','donor','anon (e***@gmail.com)','name','sirDumpsALot')),
  ('vote','outbit.lol',       jsonb_build_object('seed',true,'id','seed:hands:18','amountCents',100,'n',1,'tier','spice','dkey','seed:hands:18','donor','anon (n***@gmail.com)','name','wsbRefugee'))
) as v(kind, project_id, payload)
where not exists (
  select 1 from public.receipts r where r.payload->>'id' = v.payload->>'id'
);
