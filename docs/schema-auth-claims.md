# Schema: email sign-in + daily POWER claim

Contract for the storage behind `lib/db/auth.ts` (`AuthClaimsStore`). The
routes only talk to that interface. Implemented on Cloudflare D1; the tables
are created by `migrations/0001_init.sql`. All timestamps are INTEGER epoch
milliseconds.

## `auth_otp_codes` — one-time sign-in codes

| column       | type            | notes |
|--------------|-----------------|-------|
| `id`         | integer PK      | autoincrement |
| `email`      | text, not null  | normalized: trimmed + lowercased |
| `code_hash`  | text, not null  | hex HMAC-SHA256(`AUTH_SECRET`, `email + "\n" + code`) — never the code |
| `expires_at` | integer (ms)    | issue time + 10 min (`OTP_TTL_SEC`) |
| `attempts`   | integer, default 0 | incremented BEFORE each compare |
| `consumed_at`| integer, null   | set on success or when superseded by a newer code |
| `ip_hash`    | text            | salted hash from `lib/ratelimit.ts#ipHash`, never a raw IP |
| `created_at` | integer (ms)    | default now |

Index: `(email, consumed_at, id DESC)`; `(expires_at)` for cleanup (the daily
janitor deletes rows expired > 1 day).

Rules the backend must keep atomic:
- `issueOtp`: mark every unconsumed code for the email consumed, insert the new one
  (one `db.batch`, i.e. one transaction).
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
| `created_at`    | integer (ms)         | default now |
| `last_login_at` | integer, null        | |

Created on the first successfully verified code (find-or-create by email;
retry on handle collision; a racing create for the same email resolves to
the existing row).

## Daily claim — once per account per day

Stored as a ledger grant so balances keep folding the same way:
`receipts(kind='grant', project_id='', ip_hash='', dedupe='daily:<YYYY-MM-DD>', sub, amount)`
with `amount` in stored scale (display × 10).

- Day key = calendar date in **Asia/Ho_Chi_Minh (UTC+7, no DST)**, computed by
  `lib/power.ts#claimDayKey`. Reset at 00:00 UTC+7.
- Amount = `DAILY_CLAIM_POWER` (lib/power.ts, currently 100). No carry-over.
- **Uniqueness:** `uniq_receipts_grant ON receipts (sub, dedupe) WHERE kind = 'grant'`.
  `claimDaily` is a single `INSERT … ON CONFLICT DO NOTHING RETURNING`; no row
  back means already claimed. Insert-or-nothing is the whole gate.
- `claimedOn(sub, day)` = row exists for that pair.

## Removed

Purchases and X login are gone and their tables were not carried over to D1
(charge URLs, pack lookups, signup grants, `users` profiles, `auth_debug`).
