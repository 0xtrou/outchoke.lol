# GRANT_OFFER_GUIDE.md — platform power grants

How free-power offers ("grants") work on outchoke.lol, and the exact recipe
for adding a new one without opening an exploit.

## What a grant is

A grant is a **ledger receipt**, same as everything else:

- `receipts.kind='grant'` with payload `{id, sub, power}`
- `payload.id` = grant type name (`'signup'` today) — **this is the dedupe key**
- `payload.sub` = X account identity from the HMAC session cookie, never
  client text
- `payload.power` = stored scale (**×10 of display PWR** — 100 PWR stores as
  `1000`, see `lib/power.ts` / `toPower()`)

Grants are wallet-private: no `events` row, no public projection, invisible
outside the owner's console/ledger. They sum into balance through
`power_wallet` alongside `'pack'` rows exactly like paid top-ups.

## Why it can't be exploited (do not weaken any of these)

1. **Amount lives server-side.** The SQL function hardcodes the size and
   accepts only `p_sub` from a fail-closed verified session
   (`app/api/power/claim/route.ts` → `store.claimSignupPower` →
   `grant_signup_power(p_sub)`). There is no code path where a number the
   browser sends decides credit size. Keep it that way: every new grant gets
   its own server-side function with the amount inside.
2. **Once per account, forever.** The partial unique index
   `uniq_grant_id_sub` covers `((payload->>'id'), (payload->>'sub'))` for ALL
   rows `where kind='grant'`. It is id-agnostic — a brand-new grant id is
   automatically one-time-per-account with zero extra work. The gate is the
   index itself, not app logic; claim functions are plain
   `insert … on conflict do nothing` + `seq is null → 'dup'`.
3. **Server-decided eligibility only.** Client flags
   (`user.signupGrantClaimed` from `/api/auth/me`, which reads
   `power_wallet().claimed`) are UX mirrors for hiding the button. Unknown
   flag ⇒ show offer; the POST re-checks everything anyway.

## Current grants

| id | size | surface | definition |
|---|---|---|---|
| `signup` | 100 PWR | `/api/power/claim` (user-triggered, claimable anytime, never expires, never auto-granted) | `grant_signup_power()` — migration `20260829000001_welcome_claim_100.sql` |

History: launched at 25 PWR (migration `20260828000003_power_wallet.sql`),
bumped to 100 on 2026-08-27. The bump was safe because old accounts already
hold their `'signup'` grant row — re-running claims hits the index and
returns `dup`.

## Adding a new grant — checklist

1. **SQL first.** New migration (copy `grant_signup_power` verbatim), change:
   - new unique `payload.id` (snake_case string, e.g. `'ember-drop'`)
   - hardcoded `'power', <stored>` — stored = display PWR × 10,
     multiple of 5 so spends pour losslessly
   - function name `grant_<thing>_power(p_sub text)`, same sub regex guard,
     same insert/on-conflict/dup shape
   Apply with `supabase db query --linked --file <ABSOLUTE path>` (the CLI
   defaults to local Postgres without `--linked`; verify after by selecting
   the amount out of `pg_proc.prosrc`, one statement per file).
2. **Store bridge.** One thin method in `lib/store.ts` calling the RPC via
   `rpc(...)` — pattern: `claimSignupPower`.
3. **Route.** Copy `app/api/power/claim/route.ts`: session-gated (401
   without cookie, fail-closed), `rateLimit("grant-<thing>", ip, ...)` in
   `lib/ratelimit.ts`, response shape `{ok, alreadyClaimed, granted, rid}`.
   If eligibility needs conditions (role, age, activity), enforce them in
   the SQL function, not in the route.
4. **Display mirror constant.** Add `<THING>_CLAIM_POWER = <display PWR>` in
   `lib/power.ts` next to `SIGNUP_CLAIM_POWER`. All UI copy interpolates the
   constant — **never hardcode a number in copy or toasts** (this bit us
   once: StageSidebar had a literal "+25 POWER"). Pass `data.granted` through
   when the API returns it.
5. **Claimed-flag plumbing only if needed.** `power_wallet().claimed` is
   specific to the signup grant id. A second grant type either exposes its
   own availability boolean through `/api/auth/me` enrichment or answers via
   its own GET route — keep the mirror cheap, the POST stays authoritative.
6. **Docs.** Update the grants table above, the POWER-economy bullet in
   AGENTS.md, and `bunx tsc --noEmit` before commit.

## Non-negotiables (violations = regressions)

- Grants mint receipts, never side-channel state. Balance folds read them
  back from `receipts` — nothing else to persist.
- Never accept amount/id/sub/grant-name from request bodies.
- Never auto-grant silently into wallets; grants are user-visible actions
  (current convention: user-triggered, claimable anytime).
- Sizing changes are new `create or replace` migrations — historical
  migrations stay untouched.
- Unit word in all copy is **power/POWER**, never "PWR"; no emoji anywhere
  near offer UI (icons-only rule).
