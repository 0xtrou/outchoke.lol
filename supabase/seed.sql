-- Day-one board seed. DATA ONLY (schema lives in migrations/).
-- Every seeded project: is_seed=true. Every seeded receipt: payload.seed="true".
-- purge_seeds() strips both before production launch.
-- Idempotent: conflict guards on natural keys.

insert into public.projects (id, name, domain, tagline, emoji, house, is_seed, created_at) values
  ('outchoke.lol','OUTCHOKE','outchoke.lol','the house. ranks the wave. dethrone us.','hand',true,true,to_timestamp(0)),
  ('outbid.lol','OUTBID','outbid.lol','the OG. $100k in 48h. we all live in its shadow.','flag',false,true,to_timestamp(1)),
  ('outrank.lol','OUTRANK','outrank.lol','rank things. get ranked. profit?','chart',false,true,to_timestamp(2)),
  ('mapbid.lol','MAPBID','mapbid.lol','maps, but make it bidding. country #1 for $1.','map',false,true,to_timestamp(3)),
  ('outbit.lol','OUTBIT','outbit.lol','bits in. bits out. it''s only bits.','brain',false,true,to_timestamp(4)),
  ('uprank.lol','UPRANK','uprank.lol','uprank? in this economy?','chart',false,true,to_timestamp(5)),
  ('topapp.lol','TOPAPP','topapp.lol','apps compete. apps cry.','trophy',false,true,to_timestamp(6)),
  ('lastspot.lol','LASTSPOT','lastspot.lol','pay to not be last. dignity sold separately.','archive',false,true,to_timestamp(7)),
  ('biddirectory.lol','BIDDIR','biddirectory.lol','a directory. with bids. obviously.','archive',false,true,to_timestamp(8)),
  ('winbid.lol','WINBID','winbid.lol','everyone''s a winner. some more than others.','medal',false,true,to_timestamp(9)),
  ('instabid.lol','INSTABID','instabid.lol','bid now. regret later.','sparkles',false,true,to_timestamp(10)),
  ('overbid.lol','OVERBID','overbid.lol','the one that goes too far. every time.','badge-dollar',false,true,to_timestamp(11)),
  ('bidwall.lol','BIDWALL','bidwall.lol','a wall of bids. what did you expect.','landmark',false,true,to_timestamp(12)),
  ('outoutbid.lol','OUTOUTBID','outoutbid.lol','the clone of the clone of the clone.','rotate',false,true,to_timestamp(13)),
  ('lolrouter.lol','LOLROUTER','lolrouter.lol','routing the wave. live prices.','map',false,true,to_timestamp(14)),
  ('outbidstats.lol','BIDSTATS','outbidstats.lol','counting other people''s money.','chart',false,true,to_timestamp(15)),
  ('thefinalboss.lol','FINALBOSS','thefinalboss.lol','you bid until you can''t.','gamepad',false,true,to_timestamp(16))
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

delete from public.prompt_messages;

with pump_stems(text) as (
  values
    ('certified meme donation'),
    ('tiny hands huge applause'),
    ('this pump has lore'),
    ('posting with both hands'),
    ('meme council approved'),
    ('for the group chat'),
    ('donation deployed'),
    ('the timeline demanded it'),
    ('supporting this little gremlin'),
    ('adding one more brick to the bit'),
    ('my last brain cell said pump'),
    ('made with 100 percent internet noise'),
    ('feed the meme'),
    ('hands detected'),
    ('this project has my silly little heart'),
    ('the algorithm is clapping'),
    ('for the love of dot lol'),
    ('vibes delivered by hand'),
    ('i brought confetti'),
    ('donation from the chaos department'),
    ('pumping for the screenshot'),
    ('my inner goblin signed off'),
    ('proof i have hands'),
    ('the meme museum called'),
    ('keeping the lore alive')
), pump_endings(text) as (
  values
    ('no notes.'),
    ('respectfully.'),
    ('for science.'),
    ('with both hands.'),
    ('because why not.'),
    ('for the timeline.'),
    ('keep it weird.'),
    ('the bit continues.'),
    ('long live the joke.'),
    ('please clap.'),
    ('no context needed.'),
    ('chronically online behavior.'),
    ('made me laugh.'),
    ('for the lore.'),
    ('this one is personal.'),
    ('send help.'),
    ('hands up.'),
    ('we ride for the bit.'),
    ('the group chat agrees.'),
    ('done and dusted.')
)
insert into public.prompt_messages (kind, text)
select 'pump', stem.text || ' — ' || ending.text
from pump_stems stem cross join pump_endings ending;

with choke_stems(text) as (
  values
    ('gentle choke from the meme police'),
    ('the joke needed a plot twist'),
    ('applying silly little brakes'),
    ('the timeline asked for chaos'),
    ('issuing a certified humbling'),
    ('this bit needed seasoning'),
    ('the group chat sent me'),
    ('adding a banana peel'),
    ('activating gremlin mode'),
    ('the vibes got too loud'),
    ('meme gravity activated'),
    ('someone had to press this'),
    ('balance restored by goblin hands'),
    ('bringing comic relief'),
    ('the lore demanded resistance'),
    ('just a tiny choke'),
    ('delivery from the haterade truck'),
    ('the chaos committee voted yes'),
    ('turning the joke sideways'),
    ('adding dramatic tension'),
    ('for every action a goofy reaction'),
    ('this project needed a side quest'),
    ('i bring mild inconvenience'),
    ('consider this friendly mischief'),
    ('the meme has been gently bonked')
), choke_endings(text) as (
  values
    ('no hard feelings.'),
    ('for the bit.'),
    ('respectfully.'),
    ('with cartoon sound effects.'),
    ('the memes made me do it.'),
    ('please remain silly.'),
    ('all love.'),
    ('tiny violin playing.'),
    ('sent from the group chat.'),
    ('mischief managed.'),
    ('nothing personal.'),
    ('goblin certified.'),
    ('for balance.'),
    ('this is performance art.'),
    ('the plot thickens.'),
    ('stay weird.'),
    ('with both hands.'),
    ('chaos but make it cute.'),
    ('no lore was harmed.'),
    ('see you in the comments.')
)
insert into public.prompt_messages (kind, text)
select 'choke', stem.text || ' — ' || ending.text
from choke_stems stem cross join choke_endings ending;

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
