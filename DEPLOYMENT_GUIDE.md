# DEPLOYMENT_GUIDE.md — OUTCHOKE.LOL operator runbook

Everything needed to take a fresh machine (or a fresh Vercel project) to production.
Secrets live ONLY in root `.env.local` (gitignored) + Vercel env — never in the repo.

---

## 1. Environment variables

Copy `.env.example` → `.env.local` and fill. On Vercel: `vercel env add <NAME>` for each.

| Var | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | yes | Project → Settings → API. Server-only, never `NEXT_PUBLIC_`. |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Bypasses RLS. Server-only. Never ships to the client bundle. |
| `AUTH_SECRET` | optional | HMAC secret for session cookies. Falls back to a digest of `SUPABASE_SERVICE_ROLE_KEY`; rotating it logs everyone out. |
| `X_CLIENT_ID` | for login | X app's OAuth 2.0 Client ID (direct flow, see §3). |
| `X_CLIENT_SECRET` | for login | X app's OAuth 2.0 Client Secret. Server-only. |
| `MOONPAY_API_KEY` | money-critical | Public API key from MoonPay Commerce dashboard (Developer → API). |
| `MOONPAY_API_SECRET` | money-critical | Secret API key (bearer) from the SAME environment. Charges fail closed without both. |
| `MOONPAY_WEBHOOK_TOKEN` | money-critical | Webhook shared token (shown once at webhook creation). Credits fail closed without it. |
| `MOONPAY_PAYLINKS` | money-critical | JSON map band→**paylink** id: `{"spice":"...", ...}` |
| `MOONPAY_API_BASE` | sandbox only | `https://api.dev.hel.io`. REMOVE for production. |
| `NEXT_PUBLIC_APP_URL` | prod | e.g. `https://outchoke.lol`. Drives canonicals, sitemap, embed snippets, OG images, receipt pages. |
| `WORKER_SECRET` | optional | Guards manual `POST /api/worker`. |

## 2. Supabase (the only durable store)

Project: `outchoke-ledger` (ref `ieculvxotregvwkirbqr`), linked via `supabase/config.toml`.

```bash
cd supabase
export SUPABASE_DB_PASSWORD=$(grep SUPABASE_DB_PASSWORD ../.env.local | cut -d= -f2)
supabase migration list          # inspect remote state
supabase db push                 # apply pending migrations
supabase db query --linked --file /ABSOLUTE/path/seed.sql   # data (idempotent)
```

- Migrations = schema only (`supabase/migrations/`, never edit applied ones). Data = `seed.sql` only.
- Current state (2026-08-26): migrations through `20260826000004_receipt_public.sql` applied; `prompt_messages` seeded 500 pump + 500 choke on remote.
- Launch switch: `SELECT purge_seeds();` strips the synthetic day-one board. `prompt_messages` is reference config — NOT flagged as seed, never purged.
- RLS stays ON with **zero policies** everywhere. Service key bypasses; that's the whole model.

## 3. Twitter/X login (required for chokes)

DIRECT X OAuth 2.0 + PKCE — no Supabase Auth involved (hosted GoTrue's x-provider
mishandles PKCE state length → silent "Unable to exchange external code" failures,
see lib/auth-x.ts). We own the whole dance:

1. **X Developer app** (developer.x.com): enable User authentication settings, OAuth 2.0,
   App permissions = Read. Callback URL — **our domain**:
   ```
   https://www.outchoke.lol/api/auth/x/callback
   ```
2. Set `X_CLIENT_ID` + `X_CLIENT_SECRET` in `.env.local` and Vercel.

Behavior:
- `/api/auth/login` sets short-lived `ock_x_state`/`ock_x_verifier` cookies and 307s to x.com.
- `/api/auth/x/callback` verifies state, exchanges the code server-side (HTTP Basic),
  reads /2/users/me, mints the signed session cookie (`ock_session`), returns visitor to `/`.
- `/api/choke` rejects anonymous submissions with 401 even with a valid captcha proof — fail-closed by design.
- Access tokens are discarded at the callback; only identity (sub/handle/avatar) lives in the cookie.

Unconfigured = auth routes return 503 "login not configured" and the choke modal shows the sign-in gate then errors. Not a bug — deploy either fully configured or expect chokes disabled.
Callback failures land as rows in the `auth_debug` table (`x:*` tags) for diagnosis.

## 4. MoonPay Commerce payments

Sandbox first ([app.dev.hel.io](https://app.dev.hel.io) — fully separate env + `api.dev.hel.io`), then production.

1. Six one-time **pay links** at exact band prices (SPICE $1 / FIRE $3 / ICE $10 / MOON $25 / KING $100 / WHALE $500), matching the band ladder in `lib/power.ts`.
2. Developer → API → Enable → copy the **public API key** (`MOONPAY_API_KEY`) and the **secret API key** (`MOONPAY_API_SECRET`, bearer).
3. Developers → Webhooks → endpoint `https://YOUR-DOMAIN/api/webhook/moonpay`, scoped to the band paylinks, confirmation events. Copy the shared token (`MOONPAY_WEBHOOK_TOKEN`) once.
4. Env flip to production later: remove `MOONPAY_API_BASE`, swap keys/paylinks/token to the prod dashboard. All five change TOGETHER.
5. Gotchas: `MOONPAY_PAYLINKS` maps band → paylink id; webhook credits are idempotent on the charge id so the 12 auto-retries and dashboard replays are safe; the webhook handler ignores created/pending/expired-shaped events and grants only on confirmation-shaped payloads.

The account identity (`sub`) travels inside `additionalJSON` stamped server-side at charge creation → comes back on the webhook → keys the credit. Nothing wallet-related is trusted from the client at credit time except through that signed round-trip.

## 5. Vercel deploy

```bash
vercel link --yes --project outchoke   # the ONLY deploy target; holds all env vars
bunx tsc --noEmit                      # gate
vercel --prod --yes
```

- Production alias `outchoke.vercel.app` follows the `outchoke` project automatically. If drift ever appears: copy the newest Ready URL from `vercel ls`, then `vercel alias set <url> outchoke.vercel.app`.
- Custom domain `outchoke.lol`: attach in dashboard, then set `NEXT_PUBLIC_APP_URL=https://outchoke.lol` and redeploy (canonicals/receipt links/embed snippets read it at build+runtime).
- Vercel Hobby crons run daily (`vercel.json` `0 3 * * *` janitor). Pro can restore per-minute schedules.
- Multiple agents share working trees: re-read files before editing, commit fast, never assume your last read is current.

## 6. Post-deploy probes (60-second health check)

```bash
BASE=https://outchoke.vercel.app
curl -s  "$BASE/api/projects"            | head -c 200   # board loads
curl -s  "$BASE/api/messages?kind=pump"  | head -c 120  # quote pool non-empty
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/receipts/pump/<REAL_RID>"   # 200
curl -s -o /dev/null -w '%{http_code}\n' "$BASE/receipts/pump/99999999999"  # 404
```

Then manually: open a slide → CHOKE → sign in with X → captcha → leave a message → confirm → you should land on the victim's site and see the new receipt under `/receipts/choke/…` with your @handle. For pumps: GiftBar requires a message before checkout; after paying, the success page shows "credited …" + a view-receipt link once the webhook lands.

Find a real rid quickly:

```bash
supabase db query --linked --file /tmp/rid.sql
# select max(seq) from receipts where kind in ('vote','choke');
```

## 7. Rollback posture

- App deploys: redeploy previous deployment from the Vercel dashboard (instant alias move).
- DB migrations are append-only `CREATE OR REPLACE` functions + additive tables — rolling back app code does NOT require reverting migrations; older code simply ignores newer columns/params (all new RPC params have defaults).
- Session format changes (rare): bumping `lib/session.ts` invalidates cookies naturally via verify failure → users re-login. Fail-closed, no stale sessions.

## 8. SEO / backlink flywheel notes

- Receipt pages: SSR + ISR 300s, canonical + OG/twitter cards + JSON-LD breadcrumbs, dofollow link to `/product/:id/details`. robots.txt blocks `/api/` only — receipts are meant to be crawled.
- Embed widgets (`/embed/:id/reviews` iframe) carry visible attribution backlinks — every embedder vouches for the board.
- Sitemap intentionally lists projects, not receipts (high volume); receipts get discovered via product-page history links.
