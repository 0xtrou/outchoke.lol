# REGULATION_AUDIT — outchoke.lol

> **⚠️ HISTORICAL (2026-08-28):** the Polar rail this audit reviewed is DELETED —
> the Polar merchant account was rejected and top-ups now ride MoonPay Commerce
> (crypto, non-custodial, we are the seller of record). Polar references below are
> a record of the retired rail only. Items #5/#9 re-open under the new rail:
> VAT/sales-tax + seller-of-record duties now sit on the operator (no MoR), and
> the age-attestation "MoR bears the duty" note no longer applies.

Legal/regulatory battle-test of the app against GDPR/ePrivacy, US consumer law (FTC/UDAP), card-network rules, SEO link-scheme policy. Static source audit, 2026-08-27, branch `main` @ `1f4da26`.

**Verdict: launch-viable skeleton, 4 HIGH exposures that need work before real money scales.**

---

## ✅ STATUS — legal-shield pass 2026-08-27 (second wave)

| # | Item | Status |
|---|---|---|
| 1 | Refund carveouts / finality absolutes | **CLOSED** — terms §6 rewritten (catch-all reasons, confirmed-fault-only crediting, clean statutory carveout); disclaimer §no-refunds aligned |
| 2 | Choke takedown path | **LEGAL HALF DONE** — receipts footer promise removed (discretion framing), ERASURE.md procedure shipped, moderation surface no longer enumerated in copy; *eng half (pre-index review gate or deindex-till-reviewed) still open* |
| 3 | Link-scheme admissions | **PARTIAL** — how-it-works "backlink baked in" → "attribution link"; repo docs still say flywheel (private repo, low exposure); details snippet already neutral ("treat it like any old widget"); rel= qualification inconsistency remains an SEO-eng call |
| 4 | Paid-rank disclosure | **APP-SURFACE CLOSED** — LegalNote now carries "ranks move with spent credits" on every money-action screen; embed SVG chip still optional follow-up |
| 5 | ~~Polar MoR/VAT verification~~ | **SUPERSEDED 2026-08-28** — Polar gone; operator now carries VAT/sales-tax + seller-of-record duties on MoonPay Commerce (ops task, see REGULATION notes in DEPLOYMENT_GUIDE) |
| 6 | Privacy truth-pass | **CLOSED** — policy rewritten same day (purpose-not-mechanism), `auth_debug` TTL + consent_log TTL shipped via `20260828000005_retention_reapply.sql` |
| 7 | Erasure path | **CLOSED** — `ERASURE.md` operator runbook (removable vs non-removable split, dispute spoliation guard, logging) |
| 8 | Consent evidence server-side | **CLOSED by parallel work** — best-effort server consent evidence + version-scoped decline resurfacing live in `TermsGate.tsx` |
| 9 | Age attestation | **WATCH-LIST kept** — representation language only; the old "MoR bears check duty" note died with Polar — self-serve now |
| 10 | Copy contradictions | **MOSTLY CLOSED** — immutability wording fixed (receipts/day pages), instant-credit claims true post-spend_power refactor, market-phrasing survives only as negation ("not market data") |
| NEW | Dispute resolution layer | **ADDED** — terms §11 general boilerplate (entire agreement/severability/waiver/assignment) + informal-resolution-first + class-waiver with statutory/injunctive/small-claims carveouts |

Residuals needing humans: #5 ops verification, #2 engineering review gate, formal ADR drafting w/ counsel.

---

## 🔴 HIGH

### 1. Absolute no-refund / no-chargeback language

- `app/disclaimer/page.tsx:71-75` — "No refunds, no chargebacks, no takebacks, no undo."
- `app/terms/page.tsx:121-128` — "All payments are final and non-refundable … This is the only exception."
- `app/api/checkout/route.ts:47-49` + `components/GiftBar.tsx:235-242` — whale gate makes user type `"final"` (good informed-consent artifact, see `lib/tiers.ts:18-20`).

**Problem:** card-network chargeback rights and statutory consumer rights (EU/UK withdrawal rights, US state UDAP, fraud/duplicate/non-delivery carveouts) cannot be waived by ToS copy. Terms also reserve unilateral credit reversal "without refund" *after* delivering the paid rank result (`terms/page.tsx:178-179`) — keeping money AND clawing back the product; worst posture in a dispute.

**Fix:** carveout sentence ("nothing here waives non-waivable statutory or card-network rights"), named contact + refund-support path for technical failures. Keep the donation framing — it genuinely helps.

### 2. Choke = harassment / defamation assembly line

- Public indexed receipts reproduce user messages naming a target site (`app/receipts/[kind]/[rid]/page.tsx:175-180`).
- Successful choke receipt URLs pushed to **IndexNow within seconds** (`app/api/choke/route.ts:192-200`).
- Default-anonymous display (`payload.show=false` → `anon#` tag, `20260827000005_anon_uid.sql`).
- Moderation filter = control-char strip + 160-char cap ONLY (`app/api/choke/route.ts:27-31`). No defamation/harassment pattern filtering.
- Prompting maximizes hostility: "throw hands", "war has rules", "prove you have hands", "the candles bleed" (`components/ChokeModal.tsx`, `app/how-it-works/page.tsx:62-83`).
- **No takedown workflow exists anywhere in the repo.**

**Problem:** manufacturing searchable public allegations against third parties, machine-amplified via IndexNow, behind anonymity by default. If a target's lawyer emails, there is nothing to run.

**Fix before public launch:** pre-index moderation queue OR deindex-till-reviewed; takedown contact + SLA; defamatory-pattern blocklist; target-owner notice path.

### 3. Backlink-exchange mechanics are written down

- `AGENTS.md:39` — "Receipt pages ARE the backlink-exchange flywheel: actions → indexable pages → links."
- User-facing copy sells it: `app/product/[id]/details/page.tsx:160-176` ("widget 1 — embed ur rank · backlink included"), `app/how-it-works/page.tsx:109-114`, `app/receipts/[kind]/[rid]/page.tsx:217` ("THE backlink").
- Qualifiers inconsistent: stage/leaderboard links carry `rel="noopener nofollow sponsored"` (`components/Leaderboard.tsx:138-145`, `ProjectStage.tsx:123-131`) but details-page outbound link is plain `rel="noopener"` = followed (`product/[id]/details/page.tsx:112-120`), and review-widget whole-card links are default-followed too (`app/embed/[id]/reviews/route.ts:6-10`).

**Problem:** payment→dofollow-link intent documented in source = textbook Google link scheme if read in discovery/manual action. A manual action kills indexability — which kills the entire SEO flywheel.

**Fix:** qualify ALL paid-linked surfaces consistently; strip "backlink exchange" framing from anything crawlers can associate with payments.

### 4. Paid ranking without visible disclosure

- Rank rises with money. Disclosed only in `/terms` §3; leaderboard rows, slides, embeds, share text show "$X pumped · score N" with zero user-visible labeling. `rel="sponsored"` is crawler-visible only.
- Internal contradiction: terms swear buyers receive "no advertising rights of any contractual kind" (`app/terms/page.tsx:101-104`) while GiftBar explicitly sells rank movement + embeds + receipts + public messages = publicity.

**Problem:** FTC endorsement guides + EU UCPD both read bought-visibility-without-disclosure as deceptive.

**Fix:** one persistent microcopy chip ("rank = money in") on leaderboard/stage/embed covers most exposure.

## 🟠 MED-HIGH

### 5. Merchant-of-record / tax / seller gap

- Terms assert "Polar (polar.sh), our merchant of record" (`app/terms/page.tsx:76-78`, mirrored in privacy) but nothing in `lib/polar.ts` proves contractual MoR status.
- Zero tax/VAT/GST copy anywhere in TSX/Ts/MD; terms claim "The price shown is the full amount you pay … no hidden fees" (`terms/page.tsx:65-68`) — breaks on first VAT-inclusive-vs-exclusive surprise.
- No legal seller entity named anywhere.
- Runtime config risk: webhook maps Polar product-price ID → tier → recomputes cents, but falls back to Polar's `co.amount` when tier doesn't resolve (`app/api/webhook/polar/route.ts:91-105`) — misconfigured `POLAR_PRODUCTS` can charge X while UI shows Y. No check proves configured price == local tier price.

**Fix (ops, not code):** verify actual Polar account MoR/tax/invoice configuration before prod flip.

### 6. Privacy policy ≠ reality, three ways

| Claim | Reality |
|---|---|
| "We do not sell data, run ad trackers, or embed third-party analytics" (`app/privacy/page.tsx:20`) | `@vercel/analytics` ships in `app/layout.tsx:5` |
| Receipts keep "the IP it came from, in a raw server-side ledger" (`privacy/page.tsx:78-81`) | Code stores unsalted 64-bit FNV hash only (`lib/ratelimit.ts:15-24`). Overstated collection. Note: unsalted short hash over IPv4 space is reversible-ish → still personal data under GDPR Art.4(1); salt or reword |
| Nothing about auth logging | `auth_debug` table logs OAuth rows incl. `handle=@…` on success + provider error strings (`app/api/auth/x/callback/route.ts:15-25,79`). Created outside migrations, no retention job, never disclosed |

**Fix:** truth-pass on the policy; salt `ipHash()` or drop "raw IP" wording; disclose `auth_debug` + TTL or stop logging handles.

### 7. Erasure = zero paths

No DELETE touches receipts/projects/identity payloads anywhere (only purge_seeds/rate-limit/cooldown expiries). Privacy "Your controls" half-admits aggregated totals are undeletable — honest, but GDPR Art.17 needs *a* route.

**Fix:** documented operator procedure for purging a tw_id's linkage (moderation identity copy, uid hash, email hash) with receipt redaction-vs-aggregate split. Documented human process > silence.

## 🟡 MEDIUM

### 8. Consent evidence is localStorage-only

Acceptance stored device-side keyed to `TERMS_VERSION` (`components/TermsGate.tsx:63`); server records nothing despite holding X identity. Chargeback dispute over "never agreed to no refunds" = he-said-she-said against a client-side string.

Also: decliners never re-see material privacy changes — `DECLINED_KEY` deliberately not version-scoped (`TermsGate.tsx:10-12`), so the gate (incl. future notices) stays suppressed forever for them.

**Fix:** log `{uid_hash, TERMS_VERSION, ts}` as a receipt-kind at first authenticated action (rides checkout route or webhook). Scope decline to version or surface re-confirm when a decliner attempts an action after a bump.

### 9. Age / jurisdiction attestation-only

18+ exists as checkbox attestation (`TermsGate.tsx:143-151`) + payment-sheet line (`GiftBar.tsx:333-337`) + disclaimer wording. `/api/checkout` validates session/tier/captcha/message/project — never age, terms-state, residency, sanctions (`checkout/route.ts:19-126`).

Not deceptive as written (copy claims only confirmation, not enforcement). Polar-as-MoR bears age-check duty. Watch list item for US state age-assurance laws (LA SB-70 style). Server-side terms-version check rides free with #8 if implemented.

### 10. Copy self-contradictions

- "+$X added … **instantly**, live for everyone" (`GiftBar.tsx:213-216`) vs webhook-later crediting (success page even ships a "slow confirmation" state admitting lag, `SuccessClient.tsx:189-193`).
- Success page: "**your handle on the feed**" (`SuccessClient.tsx:225-230`) while pre-pay says anon-default with opt-in handle — flat wrong post-`anon_uid`.
- Receipt pages: "**receipts are immutable ledger entries**" (`receipts/[kind]/[rid]/page.tsx:255-258`) vs terms §10 "no warranty of … data retention" (`terms/page.tsx:210-215`).
- Optics words vs disclaimers: "u just moved the market" (`SuccessClient.tsx:180-182`), "watch the market move" (`App.tsx:114`), "on-chain-adjacent proof of work" (`receipts/[kind]/[rid]/page.tsx:42-44`), seed tagline "profit?" (`lib/seed.ts:42`). Each undermines the otherwise strong not-trading/not-gambling positioning.

**Fix:** pure text pass, ~30 min.

---

## ✅ What already holds up

- Webhook-only HMAC fail-closed crediting; amounts server-derived, browser can't set price
- Whale `"final"` typed confirmation — genuinely strong informed-consent artifact
- Session cookie httpOnly/secure/sameSite=lax; X access tokens discarded post-exchange; fail-closed verify
- Rate-limit IPs hashed at every boundary, never raw-stored
- Consent gate: true accept+decline with read-only decline path, anti-nag decline, docs reachable pre-consent, chrome hidden while undecided, re-consent on terms bump, per-action unchecked-by-default identity toggle matching DB behavior exactly
- No ad trackers/pixels beyond Vercel Analytics (#6)
- RLS zero-policy intact

## Ship order if fixing

1. #10 copy contradictions (30 min, pure text)
2. #2 choke takedown path + moderation gate (**launch blocker**)
3. #1 refund carveouts (+ #4/#3 disclosure lines ride same PR)
4. #6 privacy policy truth-pass (+ `auth_debug` TTL)
5. #8 consent-evidence receipt kind (+ decline-version scoping)
6. #5 Polar MoR/VAT account verification (ops task, not code)
