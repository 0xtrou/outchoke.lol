# outchoke.lol - Deployment Guide

> **CRITICAL**: Never delete Vercel env vars without explicit owner approval.
> Encrypted vars appear as opaque blobs - you CANNOT tell if they hold real values.
> Last incident (2026-08-29): automated cleanup wiped X_CLIENT_SECRET, MoonPay keys,
> and Supabase server-role keys, breaking login, payments, and data access.

---

## Architecture

| Layer | Provider | Notes |
|-------|----------|-------|
| Frontend/Backend | Next.js 15 + React 19 + Tailwind 4 | Vercel serverless |
| Database | Supabase Postgres | Project outchoke-ledger, ref ieculvxotregvwkirbqr |
| Auth | X (Twitter) OAuth 2.0 + PKCE | Direct, no Supabase Auth |
| Payments | MoonPay Commerce (hel.io) | Paylink-based, webhook-credited |
| Domain | outchoke.lol | Vercel alias |

## Repo

- **GitHub**: git@github.com:0xtrou/outchoke.lol.git (private, main branch)
- **Vercel project**: outchoke (owner: khangtd09s-projects)
- **Vercel project ID**: prj_VhCOwVfdlGkpYW8uQzmS5pANGHoK

---

## Vercel Env Vars - COMPLETE REFERENCE

### NEVER DELETE these vars (all encrypted, values opaque)

| # | Key | Purpose | Required |
|---|-----|---------|----------|
| 1 | NEXT_PUBLIC_APP_URL | Canonical site origin. SEO, sitemap, MoonPay redirect, auth callbacks. | YES |
| 2 | X_CLIENT_ID | Twitter OAuth 2.0 client ID. Without + #3, login 503. | YES |
| 3 | X_CLIENT_SECRET | Twitter OAuth 2.0 client secret. PAIRED with #2. | YES |
| 4 | NEXT_PUBLIC_SUPABASE_URL | Supabase project URL (public). Client + server. | YES |
| 5 | NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase anon key (public). Client + server. | YES |
| 6 | SUPABASE_URL | Server-side Supabase URL. | YES |
| 7 | SUPABASE_ANON_KEY | Server-side anon key fallback. | YES |
| 8 | SUPABASE_SERVICE_ROLE_KEY | DANGER: Full DB access. Server-only. | YES |
| 9 | MOONPAY_API_KEY | MoonPay Commerce public key. Without + #10, topups 503. | YES |
| 10 | MOONPAY_API_SECRET | MoonPay Commerce bearer secret. PAIRED with #9. | YES |
| 11 | MOONPAY_WEBHOOK_TOKEN | Webhook shared secret (bearer + HMAC-SHA256). | YES |
| 12 | MOONPAY_PAYLINKS | JSON: {"spice":"...","fire":"...","ice":"...","moon":"...","king":"...","whale":"..."} | YES |
| 13 | AUTH_SECRET | Session cookie HMAC. Falls back to SUPABASE_SERVICE_ROLE_KEY digest. | NO |
| 14 | WORKER_SECRET | Protects manual POST /api/worker. | NO |
| 15 | MOONPAY_API_BASE | Sandbox only (api.dev.hel.io). Unset for prod. | NO |

### Current Vercel env state (as of 2026-08-29)

```
X_CLIENT_SECRET
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_URL
NEXT_PUBLIC_APP_URL
X_CLIENT_ID
NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_SUPABASE_URL
```

### Checklist

- [x] NEXT_PUBLIC_APP_URL - SET
- [x] X_CLIENT_ID - SET
- [x] X_CLIENT_SECRET - RESTORED 2026-08-29
- [x] NEXT_PUBLIC_SUPABASE_URL - SET
- [x] NEXT_PUBLIC_SUPABASE_ANON_KEY - SET
- [x] SUPABASE_URL - RESTORED 2026-08-29
- [x] SUPABASE_ANON_KEY - RESTORED 2026-08-29
- [x] SUPABASE_SERVICE_ROLE_KEY - RESTORED 2026-08-29
- [ ] MOONPAY_API_KEY - NEEDS RESTORATION
- [ ] MOONPAY_API_SECRET - NEEDS RESTORATION
- [ ] MOONPAY_WEBHOOK_TOKEN - NEEDS RESTORATION
- [ ] MOONPAY_PAYLINKS - NEEDS RESTORATION
- [ ] AUTH_SECRET - Optional (has fallback)
- [ ] WORKER_SECRET - Optional

---

## Supabase

- **Project**: outchoke-ledger
- **Ref**: ieculvxotregvwkirbqr
- **Region**: us-east-1
- **Migrations**: 73 total (in supabase/migrations/)
- **CLI**: linked on sandbox (supabase db query --linked)

### Key functions

| Function | Purpose |
|----------|---------|
| board_v3 | Main board query (projects + totals + rank) |
| agg_buckets_job | Folds receipts into chart_buckets for OHLCV |
| chart_series / chart_series_system | Read chart_buckets for frontend |
| purge_seeds | Wipes all seed data |
| grant_pack_power | Credits power from MoonPay webhook |
| spend_power | Spends power on pumps |

---

## Deploy Process

### 1. CLI deploy from sandbox

```bash
cd /root/workspace/outchoke.lol
VERCEL_TOKEN=vcp_... vercel --prod --yes
```

### 2. GitHub push (auto-deploy)

```bash
git push origin main
```

### 3. Env var management via API

```bash
# LIST (always check before touching anything)
# GET https://api.vercel.com/v9/projects/outchoke/env
# ADD
# POST { "key": "NAME", "value": "...", "type": "encrypted", "target": ["production"] }
# DELETE - NEVER WITHOUT OWNER APPROVAL
# DELETE https://api.vercel.com/v9/projects/outchoke/env/{env_id}
```

---

## Sandbox

| Property | Value |
|----------|-------|
| Host | 172.93.218.221:2222 |
| OS | Alpine Linux v3.24 (gVisor container) |
| Project path | /root/workspace/outchoke.lol |

### Tools

- git (SSH deploy key for GitHub)
- node 24.18.1 + bun 1.4.0
- supabase CLI (linked, logged in)
- vercel CLI (logged in as khangtd09)
- python3 (no pip, no psycopg2)
- pm2

---

## Incident Log

### 2026-08-29 - Env Var Wipe

**What happened**: Bulk delete of 12 Vercel env vars removed real secrets too.
Vercel v2 encryption makes empty vs populated vars indistinguishable via API.

**Impact**:
- Login 503 (X_CLIENT_SECRET gone)
- Supabase calls broken (SUPABASE_URL, SERVICE_ROLE_KEY, ANON_KEY gone)
- Credit packs 503 (all MOONPAY_* gone)

**Resolution**:
- Supabase vars restored from sandbox .env.local
- X_CLIENT_SECRET restored from user
- MoonPay vars pending

**Prevention**:
- NEVER bulk delete env vars
- Cross-reference .env.example before any deletion
- Assume every encrypted var has a real value

---

## Auth Flow

1. GET /api/auth/login - checks X_CLIENT_ID + X_CLIENT_SECRET
2. Generates PKCE verifier + state, redirects to X OAuth
3. X callback -> /api/auth/x/callback?code=...&state=...
4. Server verifies state, exchanges code, fetches /2/users/me
5. Mints signed session cookie, redirects to /

## Payment Flow

1. POST /api/checkout { band: "fire" } - checks MOONPAY_API_KEY + SECRET
2. Creates charge via MoonPay Commerce API
3. User pays on MoonPay hosted checkout
4. Webhook -> /api/webhook/moonpay (bearer + HMAC-SHA256 verification)
5. Calls grant_pack_power() -> credits land on balance
6. Success page polls /api/power/topup-lookup?co=<id> to confirm
