# Schema: email sign-in + daily POWER claim

Contract for the storage behind `lib/db/auth.ts` (`AuthClaimsStore`). The
routes only talk to that interface; swap its implementation (D1) without
touching them. No SQL migration ships for these tables on Supabase — the
current implementation is a temporary REST shim and the tables below are
created by the D1 move.

## `auth_otp_codes` — one-time sign-in codes

| column       | type            | notes |
|--------------|-----------------|-------|
| `id`         | integer PK      | autoincrement |
| `email`      | text, not null  | normalized: trimmed + lowercased |
| `code_hash`  | text, not null  | hex HMAC-SHA256(`AUTH_SECRET`, `email + "\n" + code`) — never the code |
| `expires_at` | timestamp       | issue time + 10 min (`OTP_TTL_SEC`) |
| `attempts`   | integer, default 0 | incremented BEFORE each compare |
| `consumed_at`| timestamp, null | set on success or when superseded by a newer code |
| `ip_hash`    | text            | salted hash from `lib/ratelimit.ts#ipHash`, never a raw IP |
| `created_at` | timestamp       | default now |

Index: `(email, consumed_at, id DESC)`; `(expires_at)` for cleanup (delete
rows expired > 1 day).

Rules the backend must keep atomic:
- `issueOtp`: mark every unconsumed code for the email consumed, insert the new one.
- `attemptOtp`: in ONE statement, `attempts = attempts + 1` on the newest
  unconsumed code for the email and return it
  (`UPDATE ... WHERE id = (SELECT ...) RETURNING *`).
- `consumeOtp(id)`: `UPDATE ... SET consumed_at = now WHERE id = ? AND consumed_at IS NULL`;
  success only if exactly one row changed (single use).
- App side (`lib/otp.ts#checkOtp`) rejects expired, consumed, or
  `attempts > 5` codes and compares hashes in constant time.

## `accounts` — one row per verified email

| column          | type                 | notes |
|-----------------|----------------------|-------|
| `sub`           | text PK              | `u_` + 24 hex (random). Wallet key everywhere (`receipts.payload.sub`, choke/submit `payload.twId`) |
| `email`         | text UNIQUE not null | normalized address |
| `handle`        | text UNIQUE not null | public pseudonym `pumper_` + 6 hex, matches `^[A-Za-z0-9_]{1,15}$` (shown as `@handle` only on opted-in receipts) |
| `created_at`    | timestamp            | default now |
| `last_login_at` | timestamp, null      | |

Created on the first successfully verified code (find-or-create by email;
retry on handle collision; a racing create for the same email resolves to
the existing row).

## Daily claim — once per account per day

Stored as a ledger grant so balances keep folding the same way:
`receipts(kind='grant', project_id='', ip_hash='', payload={id:'daily:<YYYY-MM-DD>', sub, power})`
with `power` in stored scale (display × 10).

- Day key = calendar date in **Asia/Ho_Chi_Minh (UTC+7, no DST)**, computed by
  `lib/power.ts#claimDayKey`. Reset at 00:00 UTC+7.
- Amount = `DAILY_CLAIM_POWER` (lib/power.ts, currently 100). No carry-over.
- **Uniqueness:** `UNIQUE (payload.id, payload.sub) WHERE kind = 'grant'`
  (exists on Supabase today as `uniq_grant_id_sub`). On D1, give the grant
  rows real columns, e.g. a `power_claims(sub, day, power, rid, created_at)`
  table with `PRIMARY KEY (sub, day)`; insert-or-fail is the whole gate.
- `claimedOn(sub, day)` = row exists for that pair.

## Removed (safe to drop in the D1 move; nothing reads them any more)

Supabase objects left over from purchases and X login: `charge_urls`,
`store_charge_url`, `resolve_charge_url`, `verify_charge_exists`,
`enrich_pack_receipt`, `grant_pack_power`, `pack_lookup`, `pack_lookup_sub`,
`grant_signup_power`, `users` (+ `upsert_user_profile`,
`set_user_marketing_email`, `upsert_user_billing_email`). `auth_debug` is
only referenced by the retention janitor now.
