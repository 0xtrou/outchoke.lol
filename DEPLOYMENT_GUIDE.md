# Deploying outchoke (Cloudflare Workers)

outchoke runs on Cloudflare Workers through `@opennextjs/cloudflare`. Config:
`wrangler.jsonc`, `open-next.config.ts`, and `worker.ts` (wraps the OpenNext
worker and runs the daily janitor cron, `POST /api/worker` at 03:00 UTC).
The old Vercel + payments runbook lives in `docs/archive/` for history only.

## Secrets

```bash
# required
for k in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY AUTH_SECRET WORKER_SECRET \
         INDEXNOW_KEY RESEND_API_KEY; do npx wrangler secret put $k; done
# optional
#   EMAIL_FROM            sign-in email sender; default "outchoke <no-reply@updates.solo.engineer>"
#   DIRECT_PG_URL         or SUPABASE_DB_PASSWORD + SUPABASE_REGION (realtime LISTEN/NOTIFY bus)
```

Never echo secret values; pipe them: `printf %s "$VALUE" | npx wrangler secret put NAME`.

- `AUTH_SECRET` signs session cookies, keys the OTP code hashes and the
  big-pour captcha. Rotating it logs everyone out and invalidates codes in
  flight.
- `RESEND_API_KEY` must belong to the Resend account that owns the
  `updates.solo.engineer` sending domain. Without it, `/api/auth/email/start`
  fails closed (503) and logs `[email] RESEND_API_KEY is not set`.

## Build and deploy

```bash
npm run deploy     # build with NEXT_PUBLIC_APP_URL=https://outchoke.solo.engineer, then deploy
npm run preview    # same build, served locally by workerd
npm test           # vitest: OTP, daily-claim boundary, Resend payload
```

Pages that prerender at build read Supabase, so keep the same secrets in
`.env.production.local` (gitignored) on the machine that builds.

Domain: `outchoke.solo.engineer` is a Workers custom domain on the
solo.engineer zone; `outchoke.<account>.workers.dev` serves the same worker.

## Sign-in (email OTP)

1. `POST /api/auth/email/start {email}` — per-IP (10/10min) and per-address
   (3/10min, 10/day) limits; stores an HMAC of a 6-digit code (10 min TTL)
   and emails it through Resend. Same response whether or not the address
   has an account.
2. `POST /api/auth/email/verify {email, code}` — attempt counted before the
   constant-time compare, max 5 per code, single use; finds or creates the
   account by normalized email and sets the `ock_session` cookie.
3. `/login` is the UI; `/api/auth/logout` clears the cookie.

## Free daily POWER

`POST /api/power/claim` grants `DAILY_CLAIM_POWER` (lib/power.ts) once per
account per Asia/Ho_Chi_Minh day (reset 00:00 UTC+7). There is no purchase
path anywhere.

## Storage

Persistence for sign-in and claims sits behind `lib/db/auth.ts`; its
schema contract is `docs/schema-auth-claims.md`. Everything else is the
Supabase ledger (see `supabase/AGENTS.md`):

```bash
supabase db push                                # apply pending migrations
supabase db query --linked "select count(*) from receipts;"
```

Seed: `supabase/seed.sql` holds the quote deck only. `SELECT purge_seeds();`
wipes synthetic board rows (never prompt_messages or real data).

## Smoke test after deploy

- `/`, `/ranks`, `/how-it-works`, `/terms`, `/login`, `/console` render with
  no console errors.
- `/login` → request a code → email arrives → code signs you in.
- Console shows "claim today's 100 POWER"; after claiming it shows the next
  reset countdown; a second claim returns `alreadyClaimed`.
