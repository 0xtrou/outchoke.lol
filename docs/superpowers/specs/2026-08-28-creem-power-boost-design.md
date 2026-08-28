# Design: Creem POWER top-ups + ranking boost

Date: 2026-08-28
Status: SUPERSEDED — Creem rejected the pay-to-rank mechanic itself (2026-08-28). Live top-up rail = MoonPay Commerce (`lib/moonpay.ts`, shipped same day); Polar deleted. Part 2 (ranking boost, rail-agnostic) remains valid, pending its own go.

## Context

Polar rejected the merchant account — the `outchoke` project's top-up rail is dead until replaced.
Decision: **Creem** (MoR) becomes the top-up rail. Fees 3.9% + $0.40 all-in, no monthly, native
Customer Credits pattern (prepaid balance / top-ups is their documented use case), one-time
checkout API + signed webhooks map 1:1 onto the existing Polar flow shape.

**AUP framing (load-bearing — this is what gets the account approved):** Creem sells exactly one
product: **POWER credits** (closed-loop, in-app gamification currency, no cash-out). Ranking boost
is a *gamification sink inside our app*, never sold as traffic/engagement/advertising. Creem's
prohibited list bans "online traffic and engagement services" and "advertising on websites" is
restricted — so all commercial surfaces (checkout product names, application copy) speak credits
and in-app actions. Application copy: "self-serve credits for an online leaderboard game; credits
unlock in-app actions."

Runner-up fallback if Creem review rejects: Fungies.io (verify their prohibited list first), Dodo.

## Part 1 — Creem top-up migration

### `lib/creem.ts` (new, mirrors `lib/polar.ts` shape)

- Base `https://api.creem.io`, override via `CREEM_API_BASE` (test keys are per-environment).
- `creemEnabled` = `CREEM_API_KEY` set. `webhookSecretSet` = `CREEM_WEBHOOK_SECRET` set.
- `products: Partial<Record<BandKey, string>>` from `CREEM_PRODUCTS` JSON env (band key → `prod_…`),
  same shape as `POLAR_PRODUCTS` so the band ladder (`lib/power.ts` BANDS) stays the only price source.
- `createTopupCheckout({band, sub, origin})` → `POST /v1/checkouts`:
  ```json
  { "product_id": "<prod>",
    "request_id": "<crypto.randomUUID()>",
    "success_url": "<origin>/success",
    "metadata": { "kind": "power", "sub": "<session.sub>", "band": "<band>" } }
  ```
  → `{ id, checkout_url }`. `metadata.sub` is stamped server-side at creation — the only wallet key
  the webhook trusts (same anti-spoof model as Polar). No `{CHECKOUT_ID}` template exists, so the
  success URL is plain; the success page goes webhook-first (below).
- `verifyWebhook(rawBody, headers)`: `creem-signature` header = HMAC-SHA256(rawBody, secret) **hex**;
  timing-safe compare. Creem publishes no source IPs — signature is the only auth.
- `resolveCreemPortalUrl(checkoutId)`: GET checkout → order url/invoice if present, else null
  (printable fallback already handles null).

### `app/api/checkout/route.ts`

Swap polar imports → creem. Same contract: client sends only `band`; rate limit, X session,
band validation, 503 when not configured. Response `{ url }` unchanged — GiftBar untouched.

### `app/api/webhook/creem/route.ts` (new)

- Read **raw** body, `verifyWebhook`, else 401.
- `checkout.completed` only grants: require `object.order.status === "paid"` and
  `object.metadata.kind === "power"`; resolve band from `object.metadata.band` **server-side**
  via `bandByKey` + `BANDS` — power is re-derived from our config, never from payload amount.
  `paidCents` recorded from `object.order.amount` for receipts/FX only.
- Grant = existing `grant_pack_power(order.id, sub, power, paidCents)` — idempotent on the
  Creem **order id** (`payload.id` unique index). Replay = `{duplicate: true}` → 200.
- `refund.created` / `dispute.created`: log only in v1 (console + `auth_debug` style row,
  `creem:*` tags). No ledger clawback — money leaves via Creem payout deduction (their ToS §11.7);
  legal stance already says disputes void remaining balance.
- Unknown events → 200 no-op.

### Legacy Polar

`lib/polar.ts` and the Polar webhook route stay, dormant (env gone → disabled). Old 'pack'
receipts keep rendering; their portal resolver returns null → printable document fallback.
`/success?co=` keeps working for legacy links.

### Success page

Webhook-first: page shows pending → polls account wallet until the pack lands (bounded, ~60s),
then credited state. `?co=` resolution via `resolveCreemPortalUrl` when present.

### Env (Vercel, `outchoke` project)

`CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_PRODUCTS` (JSON, 6 bands). Create the 6 one-time
products in Creem dashboard at the same price ladder the Polar products had. Optional
`CREEM_API_BASE` for test mode. Docs: AGENTS.md payments section + DEPLOYMENT_GUIDE runbook update.

## Part 2 — Ranking boost (gamification sink)

### Economy

- Rate constant in `lib/power.ts`: `BOOST_POWER_PER_HOUR = 500` (display PWR buys one hour of
  boosted placement; tunable). `boostSeconds(power) = max(60, floor(power * 3600 / rate))`.
- Spend bounds reuse `MIN_SPEND_POWER` / `MAX_SPEND_POWER`; multiple-of-5 rule intact; stored ×10.
- Boost buys **placement, not score** — the boosted project is pinned to a spotlight slot with a
  `boosted` ring/pill until `boost_until`. Rank order/score math untouched (honest "featured
  placement" — also the AUP-safe story).

### Ledger + SQL (one migration)

- Widen `receipts_kind_check` to the live allowlist superset (`'boost'` + existing incl. `'visit'`).
- `spend_boost_power(p_project, p_sub, p_nonce, p_power, p_show, …)`: same fail-closed gates as
  `spend_power` — sub/nonce validation, per-sub advisory lock, folded-balance overdraft abort,
  nonce idempotency — atomically: burn → `receipts kind='boost'` (payload: projectId, power,
  seconds, sub, anon uid / opt-in handle per the `show` rule) → `events` row (rid-bearing) →
  `project_stats.boost_until = GREATEST(COALESCE(boost_until, now()), now()) + interval`,
  capped at now + 7 days (stacking buys days, not infinite pin).
- pg_cron fold family: fold `'boost'` receipts into `boost_until` so rebuilds reproduce state.

### Server route + client

- `POST /api/boost`: X session (fail-closed) → nonce + power validation → RPC. Mirrors `/api/pump`
  error shape. Optional message (≤160, sanitized) for ticker copy.
- UI: boost CTA on ProjectStage/details → spend sheet reusing GiftBar band chips + confirm word
  above `CONFIRM_THRESHOLD_POWER` → `engine.pushEvents` for live spotlight. Board fold handles
  `boost` events client-side (boosted flag + expiry from event ts + seconds; slides re-check
  `boostUntil` vs now on commit).
- Ticker: `isTickerEvent('boost')` → "X boosted Y · link to receipt".

### SEO flywheel

`/receipts/boost/:rid` resolves off the flat `/receipts/:rid` route (kind off the ledger, no new
page route needed beyond kind rendering) + `ReceiptOg` twin variant, `receipt_public` whitelist
projection with the same `show`/anon gating, RSS/sitemap inclusion.

## Error handling

- Webhook: verify-fail 401; malformed grant payload → 400 + `creem:*` log; duplicate → 200.
- Boost RPC: all failure codes mirror `spend_power` (`bad` / `size` / `funds`); client toasts map 1:1.
- Creem checkout create failure → same 500 surface as today ("checkout failed. try again.").

## Testing

1. `bunx tsc --noEmit`.
2. Creem test-mode top-up E2E: checkout → webhook → wallet credit → double-delivery idempotency
   (replay the same order id, expect single 'pack' receipt).
3. Boost: spend → spotlight pin + ring visible in feed; expiry returns board to organic order;
   stacking extends `boost_until`; overdraft aborted; receipt page + OG render.
4. Playwright probe for spotlight UI + success-page pending→credited flow.
5. Clean build + deploy from repo root (`vercel --prod --yes`), verify via `vercel alias ls`.

## Ops checklist before applying / launch

- Branded support email on the domain (Creem rejects on mismatch).
- Legal pages reachable; commercial copy speaks credits/in-app actions only.
- `purge_seeds()` before review — Creem rejects "inflated counts"; day-one seed board fails that read.
- Apply with product framing above; Test Mode first; expect 24–72h review.
