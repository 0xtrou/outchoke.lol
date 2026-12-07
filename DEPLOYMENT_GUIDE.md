# Deploying outchoke (Vercel + Cloudflare D1 behind a gateway Worker)

```
browser ─► opensource.solo.engineer/outchoke ─(rewrite, solo.engineer repo)─► Vercel project `outchoke` (iad1)
                                                                                   │ HTTPS + Bearer OUTCHOKE_DB_TOKEN
                                                                                   ▼
                                           Cloudflare Worker `outchoke-db` (workers.dev) ─ binding DB ─► D1 `outchoke` (ENAM)
```

The Next.js app runs natively on Vercel. The database stays on Cloudflare D1 and is reached only
through the gateway Worker `outchoke-db` (`gateway/`). Everything in production is declared in
`deploy/production.json` and applied by `scripts/deploy.ts`. Deploys are manual: no CI, no Git
auto-deploy (the Vercel project's Git link stays disconnected).

| File | Role |
|---|---|
| `deploy/production.json` | the manifest: D1 id, gateway Worker (name, D1 binding, secret names), Vercel project (settings, region, domains, cron, env names with their source), the rewrite that lives in the solo.engineer repo, the retired Worker/route. Ids are not secrets and are committed; no secret value is ever in it. |
| `scripts/deploy.ts` | applies the manifest (`bun run deploy`) and diffs live state against it (`bun run deploy check`) |
| `gateway/` | the gateway Worker (`src/index.ts`) and its wrangler config (also used by the tests and for a local D1) |
| `vercel.json` | framework, function region `iad1`, the daily cron |
| `migrations/` | D1 schema (wrangler D1 migrations, tracked in the `d1_migrations` table) |
| `.vercelignore` | what the CLI does not upload (`.deploy`, tests, gateway, ...) |
| `.deploy/` (gitignored) | `secrets.json` (generated secret values, mode 600) and the generated gateway config |

## Deploy

```bash
export CLOUDFLARE_API_TOKEN=...           # Workers Scripts + D1 (+ Workers Routes read on solo.engineer)
export CLOUDFLARE_ACCOUNT_ID=...
export VERCEL_API_KEY=...                 # team token
export SOLO_ENGINEER_RESEND_API_KEY=...   # becomes RESEND_API_KEY on Vercel
export POSTHOG_PROJECT_TOKEN=phc_...      # public PostHog token, becomes NEXT_PUBLIC_POSTHOG_TOKEN (inlined at build)

bun run deploy                 # gateway, then the Vercel app
bun run deploy gateway         # D1 migrations + gateway Worker + its secret
bun run deploy app             # Vercel project settings/domain/env, then `vercel deploy --prod`
bun run deploy env             # only the Vercel project settings + env (no deploy)
bun run deploy migrate         # only the D1 migrations
bun run deploy config          # write .deploy/outchoke-db.production.json (inspect or `wrangler deploy --dry-run -c` it)
bun run deploy rotate NAME     # new value for a generated secret, set everywhere it lives
bun run deploy check           # read-only: live state vs manifest, exit 1 on any drift
bun run deploy --prune         # (with app/env) also remove Vercel env names and domains the manifest does not declare
```

Deploy from an up-to-date `main`. `bun run deploy` is idempotent: running it twice changes nothing.
Order matters only the first time: the gateway comes first because the app's `OUTCHOKE_DB_URL`
is the gateway's workers.dev URL and `OUTCHOKE_DB_TOKEN` is the gateway's secret.

What `bun run deploy` does:

1. **D1**: checks `outchoke` exists with the manifest id (it never creates or deletes databases) and applies `migrations/`.
2. **Gateway**: `wrangler deploy` of `gateway/` with the D1 binding `DB`, on workers.dev only (no route, no custom domain, no cron); sets `OUTCHOKE_DB_TOKEN` only while the Worker lacks it.
3. **Vercel project**: framework `nextjs`, function region `iad1`, Git link disconnected, domains = its own `outchoke.vercel.app` only, env as listed below.
4. **Deploy**: `vercel deploy --prod` from this directory; Vercel installs and builds (`next build`). The cron in `vercel.json` registers with the deployment.

`bun run deploy check` compares: the D1 id; the gateway (deployed, D1 binding id, secret names, workers.dev, no route/domain/cron) and live probes (no/wrong token -> 401, the stored token -> 200, nothing at `/`); the Vercel project (settings, region, domains, Git link, cron, env names, types and plain values); that the old Worker `outchoke` and the route `opensource.solo.engineer/outchoke*` are gone; and that `https://opensource.solo.engineer/outchoke` (+ sub-pages, an API route, the OG image) answers 200 with an `x-vercel-id`. The rewrite itself lives in the solo.engineer repo (`packages/opensource/vercel.json`, manifest `apps`), and that repo's `bun run deploy check` guards it.

### Region

The D1 primary is in **ENAM** (eastern North America; the Cloudflare API reports `running_in_region: ENAM`, and the gateway answers from colo IAD). The closest Vercel region is **iad1** (Washington, D.C.), so functions run there (`vercel.json` `regions` and the project's `serverlessFunctionRegion`). A D1 read through the gateway is one round trip from iad1 to Cloudflare's IAD colo.

### Serving under /outchoke

Next runs with `basePath: "/outchoke"` (`lib/base-path.ts`), so everything lives under `/outchoke/...` on the project's own `*.vercel.app` too. `<Link>`, `router`, `redirect()` and metadata get the prefix from Next; raw `fetch`/`EventSource`/`<a>`/`<img>`/`location.href` calls prefix `BASE_PATH` themselves, and `SITE_URL` (`lib/site.ts`) is `<origin>/outchoke`. The public host `opensource.solo.engineer` is the solo-opensource Vercel project, which rewrites `/outchoke` and `/outchoke/*` to `https://outchoke.vercel.app/outchoke...`, the same way as the other apps.

## Env and secrets

Names, sources and types are in the manifest (`vercel.project.env`). Values are never printed or committed.

| Name (Vercel, production) | Source |
|---|---|
| `NEXT_PUBLIC_APP_URL` | literal `https://opensource.solo.engineer/outchoke` |
| `EMAIL_FROM` | literal `outchoke <no-reply@updates.solo.engineer>` |
| `RESEND_API_KEY` | shell `SOLO_ENGINEER_RESEND_API_KEY`; must belong to the Resend account owning `updates.solo.engineer`. Without it `/api/auth/email/start` answers 503. |
| `NEXT_PUBLIC_POSTHOG_TOKEN` | shell `POSTHOG_PROJECT_TOKEN` (public `phc_` token, inlined at build; unset = analytics off) |
| `OUTCHOKE_DB_URL` | computed: the gateway's workers.dev URL |
| `OUTCHOKE_DB_TOKEN` | generated; the same value is the gateway's secret `OUTCHOKE_DB_TOKEN` |
| `CRON_SECRET` | generated; Vercel's cron sends it as `Authorization: Bearer` to `/api/worker` |
| `AUTH_SECRET` | generated; signs session cookies, keys OTP hashes, the captcha and the IP-hash salt. Rotating signs everyone out and voids sign-in codes in flight. |
| `WORKER_SECRET` | generated; Bearer for a manual `POST /api/worker` |
| `INDEXNOW_KEY` | generated; seeds the IndexNow key (`lib/indexnow.ts` hashes it with the site URL, so the key file URL is `<site>/<hash>.txt`; rotating changes that URL) |

Gateway Worker `outchoke-db`: binding `DB` (D1 `outchoke`), secret `OUTCHOKE_DB_TOKEN`.

Generated values are created once into `.deploy/secrets.json` (mode 600) and set on a platform only
while it does not have them; an existing platform value is never overwritten, so file and platform
stay equal. **Keep a copy of `.deploy/secrets.json` in the password manager**: neither Vercel nor
Cloudflare shows a secret value again. If the file is lost, `rotate NAME` for each name.

By hand (never echo a value): `printf %s "$VALUE" | npx wrangler secret put OUTCHOKE_DB_TOKEN --name outchoke-db`.

## The gateway

`POST /query` `{sql, params?, mode: "first"|"all"|"run"}` returns the D1 result unchanged (`first`: the row or `null`).
`POST /batch` `{statements: [{sql, params?}, ...]}` runs `env.DB.batch` (one transaction) and returns the `D1Result[]`.
`401` without the exact bearer token (constant-time compare; an unset secret authorizes nothing), `405` for
non-POST, `404` (empty) for any other path, including `/`. `lib/db/d1.ts` is the client; its `batch` sends the whole
list in one request, so it stays all-or-nothing. The app never accepts caller-supplied SQL.

Cost note: every database call from the app is one gateway request. The Workers Free plan allows 100,000 requests/day per
account; the SSE streams poll `events` every 1.5s per connection (shared per instance by a 400ms cache), so heavy live
traffic is the thing to watch (Workers Paid lifts it).

## Database

```bash
npx wrangler d1 migrations create outchoke <name> -c gateway/wrangler.jsonc   # new numbered file in migrations/
npm run db:migrate:local                                                        # apply to the local D1 (gateway/.wrangler/state)
bun run deploy migrate                                                          # apply to production
bun run deploy config && npx wrangler d1 execute outchoke --remote \
  -c .deploy/outchoke-db.production.json --command "SELECT COUNT(*) FROM receipts"   # ad-hoc read
```

Never edit an applied migration. Schema notes: `ARHICTECTURE.md` §3 and `docs/schema-auth-claims.md`. Seed data:
`0002_prompt_deck.sql` (the lore deck: pumps and chokes only accept a line from it). The board itself starts empty.

## Local

```bash
npm run db:migrate:local   # once, and after adding migrations
echo 'OUTCHOKE_DB_TOKEN=dev-token' > gateway/.dev.vars          # gitignored
npm run gateway:dev        # gateway on :8787 over the local D1 (second terminal)
# .env.local: OUTCHOKE_DB_URL=http://localhost:8787  OUTCHOKE_DB_TOKEN=dev-token  AUTH_SECRET=...
bun run dev                # next dev on :3000
npm test                   # unit tests + D1 integration + gateway/client tests (real SQL on a local D1)
```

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
  `/outchoke/terms`, `/outchoke/login`, `/outchoke/console` answer 200 on `https://opensource.solo.engineer` with an `x-vercel-id` header.
- An API route that reads D1 (`/outchoke/api/projects`) and the OG image (`/outchoke/opengraph-image`) answer 200.
- `POST /outchoke/api/power/claim` signed out → 401.
- Janitor: `curl -X POST -H "Authorization: Bearer $(jq -r .WORKER_SECRET .deploy/secrets.json)" https://opensource.solo.engineer/outchoke/api/worker` → `{"ok":true,…}`.
- Email (only ever to `delivered@resend.dev`): `/login` → request a code → 200.

## Legacy hostnames

`outchoke.solo.engineer`, `outchoke.lol` and `www.outchoke.lol` were dropped on purpose (no redirects); do not add them to the
Vercel project or recreate the redirect worker. The outchoke.lol zone's MX/TXT records (mail forwarding) are untouched.
