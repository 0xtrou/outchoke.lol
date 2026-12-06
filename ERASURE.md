# ERASURE.md — operator procedure for data-removal requests

Promised publicly by `/privacy` ("Your controls") and §9/§7 of the terms.
This is the human procedure that makes those promises executable.

Contact: dm `@_solo_engineer` on X. Verify requester owns the session/account before acting:
the console shows the signed-in account's own ledger; only act on claims matching that
identity (or clear off-platform evidence like an email thread tied to a MoonPay Commerce receipt).

## What CAN be removed (per-request, no drama)

| Data | Where | Action |
|---|---|---|
| Identity linkage on anonymous receipts | `receipts.payload.twId/twHandle/dkey` (+ `uid`) | null-out the payload keys via service-key update on the exact `seq`; public page then renders anon# with no join path |
| Consent log rows | `consent_log` | delete by identity key |
| Auth-debug diagnostics | `auth_debug` | auto-purged after 30d (`20260828000005_retention_reapply.sql`); early-delete manually if asked |
| Legacy masked-email rows | pre-auth donor payloads | payload already only holds mask+hash; wipe remaining hash on request |
| Wallet/export copies | none server-side beyond ledger rows themselves | nothing extra stored |

## What CANNOT be removed (explain, don't argue)

- **Money-bearing receipt rows** (`kind='vote'/'pack'`) and their aggregates: ranks,
  candles, board totals reconcile against them. Erasing one would falsify every public
  surface built on it — this is the position stated in /privacy ("a public leaderboard
  cannot honor deletion of an aggregated total"). Offer instead: strip all identity
  linkage so the row is fully anonymous.
- **Public aggregate totals** after identity stripping: they stay as bare numbers.

## Standing protections already shipped

- `show=false` default → handles never projected without opt-in (SQL gates in
  `receipt_public`, `credit_vote` display pipeline)
- choke receipts carry internal `twId` for moderation ONLY (`payload.twId`,
  moderation-internal, never projected)
- RLS zero policies — service key is the single writer

## Money-complication branch

If the request arrives inside an active chargeback/dispute: STOP removing anything,
route to the terms §6 flow instead — partial erasure during a fight looks like spoliation.
Balance-void rules in terms §6 apply unchanged.

## Log the action

Append a row to whatever ops log exists at the time with: request date, verified
identity hash, seq list touched, payload diff summary. If no log exists yet, keep a
simple private file until #8-style consent receipts cover it.
