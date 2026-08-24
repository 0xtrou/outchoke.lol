/**
 * Raw receipts ledger — the source of truth for every dollar and every
 * interaction. Votes land here straight from the Polar webhook path, chokes
 * and metrics land here with the caller's IP. Nothing aggregates at write
 * time beyond the live fast-path counters; the /api/worker folds ALL
 * receipts and reconciles the public totals, so the $ counter can never
 * drift from what was actually paid.
 *
 *   receipt (raw, append-only, IP-stamped)
 *     └── /api/worker (cron + inline) ──▶ aggregate ──▶ totals HSET + rank ZADD
 */

import { cmd, pipeline, redisEnabled } from "./redis";

export interface VoteReceipt {
  k: "vote";
  id: string; // polar checkout id — idempotency key
  projectId: string;
  tier: string;
  amountCents: number;
  name?: string;
  ref?: string;
  ip: string; // "" for polar (server-to-server), recorded for audits
  ts: number;
  demo?: boolean;
}

export type InteractionKind = "choke" | "view" | "link" | "pump";

export interface InteractionReceipt {
  k: "interaction";
  kind: InteractionKind;
  projectId: string;
  ip: string;
  ts: number;
  n: number;
  demo?: boolean;
}

export type Receipt = VoteReceipt | InteractionReceipt;

const KEY_VOTES = "rcpt:votes";
const KEY_INTER = "rcpt:inter";
const MEM_CAP = 5000;

// Dev/demo fallback — shared globalThis singleton, same pattern as store.
const g = globalThis as unknown as { __outchokeReceipts?: Receipt[] };
const memReceipts: Receipt[] = (g.__outchokeReceipts ??= []);
g.__outchokeReceipts = memReceipts;

export async function appendReceipt(r: Receipt): Promise<void> {
  if (redisEnabled) {
    const key = r.k === "vote" ? KEY_VOTES : KEY_INTER;
    await pipeline([
      ["RPUSH", key, JSON.stringify(r)],
      ["LTRIM", key, "-10000", "-1"],
    ]);
    return;
  }
  memReceipts.push(r);
  if (memReceipts.length > MEM_CAP) memReceipts.splice(0, memReceipts.length - MEM_CAP);
}

async function readAll(): Promise<Receipt[]> {
  if (!redisEnabled) return [...memReceipts];
  const [votes, inter] = (await pipeline([
    ["LRANGE", KEY_VOTES, "0", "-1"],
    ["LRANGE", KEY_INTER, "0", "-1"],
  ])) as string[][];
  const out: Receipt[] = [];
  for (const raw of [...(votes ?? []), ...(inter ?? [])]) {
    try {
      out.push(JSON.parse(raw) as Receipt);
    } catch {
      /* skip corrupt */
    }
  }
  return out;
}

// ── aggregation ──────────────────────────────────────────────────────────

export interface ProjectAggregate {
  usdCents: number;
  votes: number;
  chokes: number;
  views: number;
  linkClicks: number;
  pumpOpens: number;
  refCents: number;
  receipts: number;
}

export interface AggregateResult {
  receipts: number;
  projects: number;
  corrected: number;
}

/**
 * Fold every receipt into per-project aggregates and reconcile the live
 * totals. Demo-receipts are excluded (demo activity is intentionally fake);
 * projects with zero real receipts keep their existing totals (seeds, demo).
 * In demo mode (no Redis) this is a no-op — nothing to reconcile.
 */
export async function aggregateReceipts(apply: {
  getProjectIds: () => Promise<string[]>;
  writeTotals: (projectId: string, agg: ProjectAggregate) => Promise<boolean>;
}): Promise<AggregateResult> {
  if (!redisEnabled) return { receipts: 0, projects: 0, corrected: 0 };

  const receipts = (await readAll()).filter((r) => !r.demo);
  const byProject = new Map<string, ProjectAggregate>();
  const refs = new Map<string, number>(); // referrer id -> cents

  for (const r of receipts) {
    let base = byProject.get(r.projectId);
    if (!base) {
      base = { usdCents: 0, votes: 0, chokes: 0, views: 0, linkClicks: 0, pumpOpens: 0, refCents: 0, receipts: 0 };
      byProject.set(r.projectId, base);
    }
    base.receipts += 1;
    if (r.k === "vote") {
      base.usdCents += r.amountCents;
      base.votes += 1;
      if (r.ref && r.ref !== r.projectId) {
        refs.set(r.ref, (refs.get(r.ref) ?? 0) + r.amountCents);
      }
    } else {
      if (r.kind === "choke") base.chokes += r.n;
      else if (r.kind === "view") base.views += r.n;
      else if (r.kind === "link") base.linkClicks += r.n;
      else if (r.kind === "pump") base.pumpOpens += r.n;
    }
  }
  for (const [ref, cents] of refs) {
    const agg = byProject.get(ref);
    if (agg) agg.refCents += cents;
  }

  const ids = new Set(await apply.getProjectIds());
  let corrected = 0;
  for (const [projectId, agg] of byProject) {
    // Only projects that exist (or seeded ids) — junk receipts never write.
    if (!ids.has(projectId)) continue;
    if (await apply.writeTotals(projectId, agg)) corrected += 1;
  }
  return { receipts: receipts.length, projects: byProject.size, corrected };
}

/** Receipts are server-only (never exposed via any API) — the raw IP is
 *  kept per record for abuse prevention + audit, as the privacy page
 *  discloses. Rate-limit/cooldown keys use the same IP transiently. */
export async function receiptCounts(): Promise<{ votes: number; interactions: number }> {
  if (!redisEnabled) {
    return {
      votes: memReceipts.filter((r) => r.k === "vote").length,
      interactions: memReceipts.filter((r) => r.k === "interaction").length,
    };
  }
  const [v, i] = (await pipeline([
    ["LLEN", KEY_VOTES],
    ["LLEN", KEY_INTER],
  ])) as number[];
  return { votes: Number(v ?? 0), interactions: Number(i ?? 0) };
}

export { cmd };
