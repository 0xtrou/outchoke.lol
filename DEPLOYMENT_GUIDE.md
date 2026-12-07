# Deploying outchoke (Cloudflare Workers + D1)

outchoke is one Cloudflare Worker (`outchoke`, Next.js via `@opennextjs/cloudflare`)
with one D1 database (`outchoke`). Everything in production is declared in
`deploy/production.json` and applied by `scripts/deploy.ts`:

| File | Role |
|---|---|
| `deploy/production.json` | the manifest: D1 ids, worker name, Workers routes, vars, secret names, `from_env` mapping. Ids are not secrets and are committed. |
| `scripts/deploy.ts` | applies the manifest with wrangler + the Cloudflare API |
| `wrangler.jsonc` | local/dev config (local D1, crons, compat flags). The deploy script turns it into `.deploy/outchoke.production.json` with the manifest's ids, vars and routes. Crons are defined only here. |
| `migrations/` | D1 schema (wrangler D1 migrations, tracked in the `d1_migrations` table) |
| `worker.ts` | wraps the OpenNext worker and runs the daily janitor cron (`POST /api/worker`, 03:00 UTC) |
| `.deploy/` (gitignored) | generated configs and `secrets.json` |

The old Supabase + Vercel setup is gone (history: `docs/archive/`).

## Deploy

```bash
export CLOUDFLARE_API_TOKEN=...      # Workers Scripts, D1, Workers Routes on solo.engineer
export CLOUDFLARE_ACCOUNT_ID=...
export SOLO_ENGINEER_RESEND_API_KEY=...   # optional; becomes RESEND_API_KEY
export POSTHOG_PROJECT_TOKEN=phc_...      # optional; public PostHog token inlined at build (NEXT_PUBLIC_POSTHOG_TOKEN)

npm run deploy                 # everything below, in order
npm run deploy -- resources    # create missing D1 databases, write their ids into the manifest
npm run deploy -- migrate      # apply pending migrations/ to production D1
npm run deploy -- secrets      # set missing secrets on the worker
npm run deploy -- rotate NAME  # new value for one platform secret (AUTH_SECRET, WORKER_SECRET, INDEXNOW_KEY)
npm run deploy -- config       # only write .deploy/outchoke.production.json
```

`npm run deploy` runs `bun scripts/deploy.ts`:

1. **resources**: every D1 database in the manifest exists (created when missing; a new id is
   written back to `deploy/production.json` — commit it).
2. **migrate**: `wrangler d1 migrations apply outchoke --remote`.
3. **build**: `opennextjs-cloudflare build` with `NEXT_PUBLIC_APP_URL` from the manifest.
4. **deploy**: `wrangler deploy -c .deploy/outchoke.production.json`, attaching the Workers
   route `opensource.solo.engineer/outchoke*` on zone `solo.engineer` (one pattern: it also
   matches `/outchoke?x=1`, which a plain `/outchoke` route misses) (`workers.dev` stays on). No DNS records are managed here.
5. **secrets** (below).

### Serving under /outchoke

The app is served at **https://opensource.solo.engineer/outchoke**. The host
`opensource.solo.engineer` is shared: its index worker (owned by the solo.engineer repo) takes
`opensource.solo.engineer/*`, and the more specific routes above win for this app. Next runs with
`basePath: "/outchoke"` (`lib/base-path.ts`), so OpenNext emits static assets under
`.open-next/assets/outchoke/`. `<Link>`, `router`, `redirect()` and metadata get the prefix from
Next; raw `fetch`/`EventSource`/`<a>`/`<img>`/`location.href` calls prefix `BASE_PATH` themselves,
and `SITE_URL` (`lib/site.ts`) is `<origin>/outchoke`.

## Secrets

| Name | Source | Notes |
|---|---|---|
| `AUTH_SECRET` | generated | signs session cookies, keys OTP hashes, the big-pour captcha and the IP-hash salt. Production fails closed without it. Rotating signs everyone out and voids codes in flight. |
| `WORKER_SECRET` | generated | Bearer token for `POST /api/worker` (the cron sends it) |
| `INDEXNOW_KEY` | generated | seeds the IndexNow key |
| `RESEND_API_KEY` | `from_env` ← `SOLO_ENGINEER_RESEND_API_KEY` | must belong to the Resend account owning `updates.solo.engineer`. Without it `/api/auth/email/start` answers 503 and logs `[email] RESEND_API_KEY is not set`. |

Platform secrets are generated once into `.deploy/secrets.json` (mode 600) and set on the worker
only when it does not have them yet. A value is generated only while the worker lacks that
secret, so losing the file never silently replaces production values — restore it from the
password manager or `rotate` the secret. **Keep a copy of `.deploy/secrets.json` in the password
manager**; Cloudflare never shows secret values again. `from_env` secrets are re-set from the
shell on every run; when the variable is unset the script warns and skips.

Never echo secret values. By hand: `printf %s "$VALUE" | npx wrangler secret put NAME --name outchoke`.

Plain vars (`NEXT_PUBLIC_APP_URL`, `EMAIL_FROM`) live in the manifest's `vars`.

## Database

```bash
npx wrangler d1 migrations create outchoke <name>    # new numbered file in migrations/
npm run db:migrate:local                             # apply to the local D1 (.wrangler/state)
npm run deploy -- migrate                            # apply to production
npm run deploy -- config && npx wrangler d1 execute outchoke --remote \
  -c .deploy/outchoke.production.json --command "SELECT COUNT(*) FROM receipts"   # ad-hoc read
```

Never edit an applied migration. Schema notes: `ARHICTECTURE.md` §3 and
`docs/schema-auth-claims.md`. Seed data: `0002_prompt_deck.sql` (the lore deck — pumps and chokes
only accept a line from it). The board itself starts empty.

## Local

```bash
npm run db:migrate:local   # once, and after adding migrations
bun run dev                # next dev; bindings (local D1) via initOpenNextCloudflareForDev
npm run preview            # production build served by workerd on :8787
npm test                   # unit tests + D1 integration tests (real SQL on a local D1)
```

`.dev.vars` (gitignored) holds local secrets, e.g. `AUTH_SECRET=...`. Without `AUTH_SECRET` a
production build (preview) refuses to sign sessions.

## Sign-in (email OTP)

1. `POST /api/auth/email/start {email}` — per-IP (10/10min) and per-address (3/10min, 10/day)
   limits; stores an HMAC of a 6-digit code (10 min TTL) and emails it through Resend. Same
   response whether or not the address has an account.
2. `POST /api/auth/email/verify {email, code}` — attempt counted before the constant-time
   compare, max 5 per code, single use; finds or creates the account by normalized email and
   sets the `ock_session` cookie.
3. `/login` is the UI; `/api/auth/logout` clears the cookie.

## Free daily POWER

`POST /api/power/claim` grants `DAILY_CLAIM_POWER` (lib/power.ts) once per account per
Asia/Ho_Chi_Minh day (reset 00:00 UTC+7). There is no purchase path anywhere.

## Smoke test after deploy

- `/outchoke`, `/outchoke/ranks`, `/outchoke/stats`, `/outchoke/u`, `/outchoke/how-it-works`,
  `/outchoke/terms`, `/outchoke/login`, `/outchoke/console` answer 200 with no console errors on
  `https://opensource.solo.engineer`.
- `POST /api/power/claim` signed out → 401.
- Janitor: `curl -X POST -H "Authorization: Bearer $(jq -r .WORKER_SECRET .deploy/secrets.json)" https://opensource.solo.engineer/outchoke/api/worker` → `{"ok":true,…}`.
- With `RESEND_API_KEY` set: `/login` → request a code → email arrives → code signs you in →
  console shows "claim today's 100 POWER"; a second claim returns `alreadyClaimed`.

## Legacy hostnames

`outchoke.solo.engineer`, `outchoke.lol` and `www.outchoke.lol` are attached (as Workers custom
domains) to the shared `solo-legacy-redirects` worker, owned by the solo.engineer repo, which
301s every request to `https://opensource.solo.engineer/outchoke` with path and query kept. Nothing
in this repo deploys or manages them. The outchoke.lol zone's MX/TXT records (mail forwarding) are
untouched.
