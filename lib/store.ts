/**
 * Store: typed data functions over Cloudflare D1 (schema: migrations/).
 *
 * The ledger (`receipts`) is the only source of truth. Projections
 * (project_stats, chart_buckets, donors) and live `events` rows are written
 * by the receipts AFTER INSERT triggers inside the inserting statement, so a
 * receipt and everything derived from it land together or not at all.
 * Money-like gates are single statements or one `db.batch` (one
 * transaction): the overdraft check lives in the INSERT's WHERE clause, and
 * nonces/proofs/claims are unique indexes.
 */

import { all, db, first, nowMs, run } from "./db/d1";
import { MAX_PROJECTS } from "./seed";
import { projectIconKey, type ProjectIconKey } from "./icons";
import { ipHash } from "./ratelimit";
import type { LiveEvent, RankedProject } from "./types";

// ── shared shapes + helpers ────────────────────────────────────────────────

const ANON_UID = /^anon#[0-9a-f]{6}$/;
const HANDLE_NAME = /^@[A-Za-z0-9_]{1,15}$/;
const DAY_MS = 86_400_000;

interface ReceiptRow {
  seq: number;
  kind: string;
  project_id: string;
  ts: number;
  sub: string | null;
  dedupe: string | null;
  amount: number;
  n: number;
  tier: string | null;
  msg: string | null;
  name: string | null;
  uid: string | null;
  rating: number | null;
  show: number;
  tw_handle: string | null;
}

/** Display label for a pump: opted-in @handle, else the anon# tag. */
function voteWho(r: { name: string | null; uid: string | null }): string {
  const name = r.name ?? "";
  if (name && name.toLowerCase() !== "anon") return name;
  return r.uid || "anon";
}

/** Display label for a choke or listing: @handle only when opted in. */
function chokeWho(r: { show: number; tw_handle: string | null; uid: string | null }): string {
  if (r.show && r.tw_handle) return `@${r.tw_handle}`;
  return r.uid || "anon";
}

function whoOf(r: ReceiptRow): string {
  return r.kind === "vote" ? voteWho(r) : chokeWho(r);
}

/** Digest label: opted-in identity only, else null (renders "someone"). */
function digestWho(r: { kind: string; name: string | null; show: number; tw_handle: string | null }): string | null {
  if (r.kind === "vote") return r.name && HANDLE_NAME.test(r.name) ? r.name : null;
  return r.show && r.tw_handle ? r.tw_handle : null;
}

function clampPage(page: number): number {
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
}

function clampPer(per: number, max: number): number {
  return Math.min(Math.max(Number.isFinite(per) ? Math.floor(per) : 1, 1), max);
}

function pageCount(total: number, per: number): number {
  return Math.max(1, Math.ceil(total / Math.max(per, 1)));
}

/** Strip control characters (and optionally pictographs), trim, cap 160. Empty → null. */
function cleanMsg(raw: string | undefined, stripPictographs = false): string | null {
  // eslint-disable-next-line no-control-regex
  let s = String(raw ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
  if (stripPictographs) s = s.replace(/[\u{1F000}-\u{1FAFF}☀-➿️⬀-⯿]/gu, "");
  s = s.trim();
  if (!s) return null;
  return Array.from(s).slice(0, 160).join("");
}

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function countOf(r: { results: unknown[] }): number {
  return Number((r.results[0] as { n?: number } | undefined)?.n ?? 0);
}

/** Search filter shared by the account ledgers (?2 = query; LIKE is ASCII case-insensitive). */
const Q_FILTER = `(?2 = '' OR project_id LIKE '%' || ?2 || '%' OR COALESCE(msg, '') LIKE '%' || ?2 || '%'
  OR COALESCE(tier, '') LIKE '%' || ?2 || '%' OR CAST(seq AS TEXT) = ?2 OR kind LIKE '%' || ?2 || '%')`;

/** Wallet fold for account ?1, stored scale: grants in − spends out. */
const BALANCE_SQL = `SELECT COALESCE(SUM(CASE kind WHEN 'grant' THEN amount ELSE -amount END), 0) AS b
  FROM receipts WHERE sub = ?1 AND kind IN ('grant', 'vote')`;

interface BoardRow {
  id: string;
  name: string;
  domain: string;
  tagline: string;
  emoji: string;
  house: number;
  created_at: number;
  usd_cents: number;
  votes: number;
  chokes: number;
  views: number;
  link_clicks: number;
  pump_opens: number;
  searches: number;
  ref_cents: number;
  engagement_score: number;
  rank: number;
  ld_rid: number | null;
  ld_name: string | null;
  ld_uid: string | null;
  ld_amount: number | null;
  ld_tier: string | null;
  ld_ts: number | null;
}

function toRanked(r: BoardRow): RankedProject {
  const votes = Number(r.votes);
  const chokes = Number(r.chokes);
  const linkClicks = Number(r.link_clicks);
  const pumpOpens = Number(r.pump_opens);
  return {
    id: r.id,
    name: r.name,
    domain: r.domain,
    tagline: r.tagline,
    icon: projectIconKey(r.emoji),
    house: r.house ? true : undefined,
    createdAt: Number(r.created_at),
    usdCents: Number(r.usd_cents),
    votes,
    clicks: chokes,
    views: Number(r.views),
    linkClicks,
    pumpOpens,
    searches: Number(r.searches),
    refCents: Number(r.ref_cents),
    rank: Number(r.rank),
    engagements: votes + chokes + linkClicks + pumpOpens,
    engagementScore: Number(r.engagement_score),
    lastDonor:
      r.ld_rid != null
        ? {
            display: voteWho({ name: r.ld_name, uid: r.ld_uid }),
            handle: "",
            amountCents: Number(r.ld_amount ?? 0),
            tier: r.ld_tier ?? "",
            ts: Number(r.ld_ts ?? 0),
            rid: Number(r.ld_rid),
          }
        : null,
  };
}

// ── public types ───────────────────────────────────────────────────────────

export interface SpendPowerArgs {
  projectId: string;
  sub: string;
  /** idempotency nonce minted client-side pre-flight */
  nonce: string;
  /** power in DISPLAY units (integer POWER); stored as ×10 here */
  power: number;
  band: string;
  name?: string;
  anonUid?: string;
  clientId?: string;
  refDomain?: string;
  msg?: string;
  rating?: number;
}

export interface SpendResult {
  ok: boolean;
  code?: "bad" | "size" | "dup" | "broke";
  /** stored scale: post-spend balance on success, current balance when broke */
  balance?: number;
  rid?: number;
  from?: number;
  to?: number;
}

export interface LedgerRow {
  rid: number;
  kind: string;
  projectId: string;
  ts: number;
  /** power in STORED scale (legacy cents) */
  powerStored: number;
  flow: "in" | "out";
  label: string;
  msg: string;
  who: string;
}

export interface SubmitInput {
  id: string;
  name: string;
  tagline?: string;
  icon?: ProjectIconKey;
}

export interface PublicReceipt {
  rid: number;
  kind: "vote" | "choke" | "submit";
  projectId: string;
  ts: number;
  tier: string;
  amountCents: number;
  who: string; // ready-to-render label — show-gated
  dkey: string;
  uid: string; // anon# tag, present only on anonymous rows
  twHandle: string;
  msg: string;
  rating: number;
}

export interface PublicReceiptRow {
  seq: number;
  kind: "vote" | "choke" | "submit";
  project_id: string;
  ts: number;
  tier: string;
  amount_cents: number;
  msg: string;
  who: string;
}

interface Paged<R> {
  total: number;
  pages: number;
  page: number;
  rows: R[];
}

type LedgerDbRow = {
  seq: number;
  kind: string;
  project_id: string;
  ts: number;
  amount: number;
  tier: string | null;
  msg: string | null;
  name: string | null;
  uid: string | null;
};

function toLedger(r: LedgerDbRow): LedgerRow {
  return {
    rid: Number(r.seq),
    kind: r.kind,
    projectId: r.project_id ?? "",
    ts: Number(r.ts),
    powerStored: Number(r.amount),
    flow: r.kind === "vote" ? "out" : "in",
    label: r.tier ?? "",
    msg: r.msg ?? "",
    who: r.name || r.uid || "",
  };
}

const LEDGER_FLOW = `(?3 = 'all' OR (?3 = 'in' AND kind = 'grant') OR (?3 = 'out' AND kind = 'vote'))`;

function toPublic(r: ReceiptRow): PublicReceipt {
  let twHandle = "";
  if (r.show && r.tw_handle) twHandle = r.tw_handle;
  else if (r.kind === "vote" && r.name && HANDLE_NAME.test(r.name)) twHandle = r.name.slice(1);
  return {
    rid: Number(r.seq),
    kind: r.kind as PublicReceipt["kind"],
    projectId: r.project_id,
    ts: Number(r.ts),
    tier: r.tier ?? "",
    amountCents: Number(r.amount ?? 0),
    who: whoOf(r),
    dkey: "",
    uid: r.uid ?? "",
    twHandle,
    msg: r.msg ?? "",
    rating: Number(r.rating ?? 0),
  };
}

function receiptRows(rows: ReceiptRow[]) {
  return rows.map((r) => ({
    rid: Number(r.seq),
    projectId: r.project_id,
    ts: Number(r.ts),
    uid: r.uid ?? "",
    tier: r.tier ?? "",
    amountCents: Number(r.amount ?? 0),
    msg: r.msg ?? "",
    rating: Number(r.rating ?? 0),
  }));
}

function randomInt(max: number): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] % max;
}

// ── the store ──────────────────────────────────────────────────────────────

export const store = {
  async listProjects(limit = MAX_PROJECTS): Promise<RankedProject[]> {
    const rows = await all<BoardRow>(
      `SELECT b.*, l.seq AS ld_rid, l.name AS ld_name, l.uid AS ld_uid, l.amount AS ld_amount,
              l.tier AS ld_tier, l.ts AS ld_ts
       FROM board_view b
       LEFT JOIN receipts l ON l.seq = (
         SELECT MAX(r.seq) FROM receipts r WHERE r.project_id = b.id AND r.kind = 'vote')
       ORDER BY b.rank ASC LIMIT ?`,
      limit
    );
    return rows.map(toRanked);
  },

  async projectExists(id: string): Promise<boolean> {
    return (await first(`SELECT 1 AS x FROM projects WHERE id = ?`, id)) !== null;
  },

  /**
   * THE pump path. One batch = one transaction: rank before, the debit
   * (INSERT … WHERE balance >= amount — the overdraft check and the write are
   * one statement, so concurrent spends serialize and can never take the
   * wallet below zero; the nonce is a unique index), rank after, balance.
   */
  async spendPower(args: SpendPowerArgs): Promise<SpendResult> {
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(args.sub ?? "")) return { ok: false, code: "bad" };
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(args.nonce ?? "")) return { ok: false, code: "bad" };
    const power = Number(args.power);
    if (!Number.isInteger(power) || power < 5 || power > 50000 || power % 5 !== 0) {
      return { ok: false, code: "size" };
    }
    const stored = power * 10;
    const rating = args.rating && args.rating >= 1 && args.rating <= 5 ? Math.round(args.rating) : null;
    const name = args.name || null;
    const uid = !name && ANON_UID.test(args.anonUid ?? "") ? args.anonUid! : null;
    const d = db();
    const rankSql = `SELECT rank FROM board_view WHERE id = ?`;
    const [before, ins, after, bal] = await d.batch([
      d.prepare(rankSql).bind(args.projectId),
      d
        .prepare(
          `INSERT INTO receipts (kind, project_id, sub, dedupe, amount, tier, name, ref, client, msg, rating, uid)
           SELECT 'vote', ?2, ?1, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11
           WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?2)
             AND (${BALANCE_SQL}) >= ?4
           ON CONFLICT DO NOTHING
           RETURNING seq`
        )
        .bind(
          args.sub,
          args.projectId,
          args.nonce,
          stored,
          args.band,
          name,
          args.refDomain || null,
          args.clientId || null,
          cleanMsg(args.msg),
          rating,
          uid
        ),
      d.prepare(rankSql).bind(args.projectId),
      d.prepare(BALANCE_SQL).bind(args.sub),
    ]);
    const balance = Number((bal.results[0] as { b?: number } | undefined)?.b ?? 0);
    const seq = (ins.results[0] as { seq?: number } | undefined)?.seq;
    if (seq != null) {
      return {
        ok: true,
        rid: Number(seq),
        balance,
        from: (before.results[0] as { rank?: number } | undefined)?.rank,
        to: (after.results[0] as { rank?: number } | undefined)?.rank,
      };
    }
    if (await first(`SELECT 1 AS x FROM receipts WHERE kind = 'vote' AND dedupe = ?`, args.nonce)) {
      return { ok: false, code: "dup" };
    }
    if (!(await this.projectExists(args.projectId))) return { ok: false, code: "bad" };
    return { ok: false, code: "broke", balance };
  },

  /** Balance in STORED scale (grants in − spends out). */
  async powerBalance(sub: string): Promise<number> {
    const r = await first<{ b: number }>(BALANCE_SQL, sub);
    return Number(r?.b ?? 0);
  },

  /** Own-wallet history — credits (daily grants) and spends, newest first. */
  async powerLedger(
    sub: string,
    page = 1,
    per = 20,
    flow: "all" | "in" | "out" = "all",
    q = ""
  ): Promise<{ total: number; rows: LedgerRow[] }> {
    const p = clampPage(page);
    const n = clampPer(per, 100);
    const where = `sub = ?1 AND kind IN ('grant', 'vote') AND ${LEDGER_FLOW} AND ${Q_FILTER}`;
    const d = db();
    const [rows, count] = await d.batch([
      d
        .prepare(
          `SELECT seq, kind, project_id, ts, amount, tier, msg, name, uid FROM receipts
           WHERE ${where} ORDER BY seq DESC LIMIT ?4 OFFSET ?5`
        )
        .bind(sub, q ?? "", flow, n, (p - 1) * n),
      d.prepare(`SELECT COUNT(*) AS n FROM receipts WHERE ${where}`).bind(sub, q ?? "", flow),
    ]);
    return { total: countOf(count), rows: (rows.results as LedgerDbRow[]).map(toLedger) };
  },

  /** Session-owned single ledger row (per-receipt PDF source of truth). */
  async powerLedgerRow(sub: string, rid: number): Promise<LedgerRow | null> {
    if (!Number.isInteger(rid)) return null;
    const r = await first<LedgerDbRow>(
      `SELECT seq, kind, project_id, ts, amount, tier, msg, name, uid FROM receipts
       WHERE seq = ? AND sub = ? AND kind IN ('grant', 'vote')`,
      rid,
      sub
    );
    return r ? toLedger(r) : null;
  },

  /** Views/links/pumps/searches. False when the dedupe window already
   *  consumed this event. */
  async recordMetric(
    projectId: string,
    kind: "view" | "link" | "pump" | "search",
    n = 1,
    ipHash = "",
    dedupeKey = ""
  ): Promise<boolean> {
    if (n < 1) return false;
    const r = await first<{ seq: number }>(
      `INSERT INTO receipts (kind, project_id, ip_hash, n, dedupe) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING RETURNING seq`,
      kind,
      projectId,
      ipHash,
      Math.floor(n),
      dedupeKey || null
    );
    return r !== null;
  },

  async readEvents(since: number, limit = 80): Promise<LiveEvent[]> {
    const rows = await all<{ id: number; type: string; project_id: string | null; payload: string }>(
      `SELECT id, type, project_id, payload FROM events WHERE id > ? ORDER BY id ASC LIMIT ?`,
      Math.max(0, Math.floor(since) || 0),
      limit
    );
    return rows.map((row) => {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(row.payload) as Record<string, unknown>;
      } catch {
        /* malformed payload — ship the envelope */
      }
      return {
        ...(payload as Partial<LiveEvent>),
        id: String(row.id),
        type: row.type as LiveEvent["type"],
        projectId: row.project_id ?? undefined,
        ts: Number((payload as { ts?: number }).ts ?? Date.now()),
      } as LiveEvent;
    });
  },

  /** Presence: refresh this client, prune stale ones, count the live ones. */
  async touchViewers(clientId: string, ttlSec = 90): Promise<number> {
    const now = nowMs();
    const d = db();
    const [, , count] = await d.batch([
      d
        .prepare(
          `INSERT INTO viewers (client_id, last_seen) VALUES (?, ?)
           ON CONFLICT (client_id) DO UPDATE SET last_seen = excluded.last_seen`
        )
        .bind(clientId, now),
      d.prepare(`DELETE FROM viewers WHERE last_seen < ?`).bind(now - ttlSec * 1000),
      d.prepare(`SELECT COUNT(*) AS n FROM viewers`),
    ]);
    return countOf(count);
  },

  async latestEventId(): Promise<number> {
    const r = await first<{ id: number }>(`SELECT COALESCE(MAX(id), 0) AS id FROM events`);
    return Number(r?.id ?? 0);
  },

  /** First-party attribution beacon — one quiet ledger row per session-bucket. */
  async recordVisit(v: {
    project?: string;
    path: string;
    refHost?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmTerm?: string;
    dedupeKey?: string;
    ipHash?: string;
  }): Promise<boolean> {
    if (!v.path || v.path.length > 200) return false;
    const project = !v.project || v.project === "site" || v.project.length > 120 ? "site" : v.project;
    const meta = JSON.stringify({
      path: v.path.slice(0, 200),
      rh: (v.refHost ?? "").slice(0, 100),
      us: (v.utmSource ?? "").slice(0, 64),
      um: (v.utmMedium ?? "").slice(0, 64),
      uc: (v.utmCampaign ?? "").slice(0, 64),
      ut: (v.utmTerm ?? "").slice(0, 64),
    });
    try {
      await run(
        `INSERT INTO receipts (kind, project_id, ip_hash, dedupe, meta) VALUES ('visit', ?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
        project,
        v.ipHash ?? "",
        (v.dedupeKey ?? "").slice(0, 200) || null,
        meta
      );
      return true;
    } catch {
      return false;
    }
  },

  /** Traffic-source rollup for /stats — utm:<source> / ref:<host> / direct. */
  async visitSources(days = 7): Promise<{ src: string; n: number }[]> {
    try {
      const since = nowMs() - Math.max(1, Math.floor(days) || 7) * DAY_MS;
      return await all<{ src: string; n: number }>(
        `SELECT src, COUNT(*) AS n FROM (
           SELECT CASE
             WHEN COALESCE(json_extract(meta, '$.us'), '') <> '' THEN 'utm:' || json_extract(meta, '$.us')
             WHEN COALESCE(json_extract(meta, '$.rh'), '') <> '' THEN 'ref:' || json_extract(meta, '$.rh')
             ELSE 'direct' END AS src
           FROM receipts WHERE kind = 'visit' AND ts > ?)
         GROUP BY src ORDER BY n DESC LIMIT 12`,
        since
      );
    } catch {
      return [];
    }
  },

  /** Mean user rating (1..5) + rated-receipt count for a project. */
  async projectRating(id: string): Promise<{ n: number; avg: number }> {
    try {
      const r = await first<{ n: number; avg: number | null }>(
        `SELECT COUNT(*) AS n, AVG(rating) AS avg FROM receipts
         WHERE project_id = ? AND kind IN ('vote', 'choke') AND rating BETWEEN 1 AND 5`,
        id
      );
      const n = Number(r?.n ?? 0);
      return { n, avg: n ? Math.round(Number(r?.avg ?? 0) * 100) / 100 : 0 };
    } catch {
      return { n: 0, avg: 0 };
    }
  },

  /** One UTC day of msg-bearing pump/choke receipts — show-gated labels. */
  async dayDigest(date: string): Promise<{
    totals: { usd: number; pumps: number; chokes: number };
    projects: { id: string; n: number; cents: number }[];
    rows: {
      rid: number;
      kind: "vote" | "choke";
      projectId: string;
      ts: number;
      who: string;
      tier: string;
      cents: number;
      msg: string;
    }[];
  } | null> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const start = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(start)) return null;
    const win = `kind IN ('vote', 'choke') AND ts >= ?1 AND ts < ?2 AND COALESCE(msg, '') <> ''`;
    try {
      const d = db();
      const [totals, movers, top] = await d.batch([
        d
          .prepare(
            `SELECT COALESCE(SUM(amount), 0) AS usd, COALESCE(SUM(kind = 'vote'), 0) AS pumps,
                    COALESCE(SUM(kind = 'choke'), 0) AS chokes
             FROM receipts WHERE ${win}`
          )
          .bind(start, start + DAY_MS),
        d
          .prepare(
            `SELECT project_id AS id, COUNT(*) AS n, SUM(amount) AS cents FROM receipts WHERE ${win}
             GROUP BY project_id ORDER BY cents DESC LIMIT 20`
          )
          .bind(start, start + DAY_MS),
        d
          .prepare(
            `SELECT seq, kind, project_id, ts, tier, amount, msg, name, show, tw_handle FROM receipts
             WHERE ${win} ORDER BY amount DESC, seq DESC LIMIT 50`
          )
          .bind(start, start + DAY_MS),
      ]);
      const t = (totals.results[0] ?? {}) as { usd?: number; pumps?: number; chokes?: number };
      return {
        totals: { usd: Number(t.usd ?? 0), pumps: Number(t.pumps ?? 0), chokes: Number(t.chokes ?? 0) },
        projects: (movers.results as { id: string; n: number; cents: number }[]).map((m) => ({
          id: m.id,
          n: Number(m.n),
          cents: Number(m.cents ?? 0),
        })),
        rows: (top.results as ReceiptRow[]).map((r) => ({
          rid: Number(r.seq),
          kind: r.kind as "vote" | "choke",
          projectId: r.project_id,
          ts: Number(r.ts),
          who: digestWho(r) ?? "someone",
          tier: r.tier ?? "",
          cents: Number(r.amount ?? 0),
          msg: r.msg ?? "",
        })),
      };
    } catch {
      return null;
    }
  },

  async projectDayDigest(
    project: string,
    days = 7
  ): Promise<{
    days: {
      day: string;
      amount: number;
      pumps: number;
      chokes: number;
      topMsg?: string;
      topWho?: string | null;
      topRid?: number;
    }[];
  }> {
    try {
      const todayStart = Math.floor(nowMs() / DAY_MS) * DAY_MS;
      const rows = await all<ReceiptRow>(
        `SELECT seq, kind, ts, amount, msg, name, show, tw_handle FROM receipts
         WHERE project_id = ? AND kind IN ('vote', 'choke') AND ts >= ? AND COALESCE(msg, '') <> ''
         ORDER BY ts DESC`,
        project.toLowerCase(),
        todayStart - Math.max(1, Math.floor(days) || 7) * DAY_MS
      );
      const byDay = new Map<string, { day: string; amount: number; pumps: number; chokes: number; top?: ReceiptRow }>();
      for (const r of rows) {
        const day = utcDay(Number(r.ts));
        const e = byDay.get(day) ?? { day, amount: 0, pumps: 0, chokes: 0 };
        if (r.kind === "vote") {
          e.amount += Number(r.amount);
          e.pumps += 1;
          if (!e.top || Number(r.amount) > Number(e.top.amount)) e.top = r;
        } else {
          e.chokes += 1;
        }
        byDay.set(day, e);
      }
      return {
        days: [...byDay.values()]
          .sort((a, b) => (a.day < b.day ? 1 : -1))
          .map((e) => ({
            day: e.day,
            amount: e.amount,
            pumps: e.pumps,
            chokes: e.chokes,
            ...(e.top ? { topMsg: e.top.msg ?? "", topWho: digestWho(e.top), topRid: Number(e.top.seq) } : {}),
          })),
      };
    } catch {
      return { days: [] };
    }
  },

  /** Earliest UTC date with pump/choke receipts — bounds the /day archive. */
  async firstReceiptDay(): Promise<string | null> {
    try {
      const r = await first<{ ts: number | null }>(`SELECT MIN(ts) AS ts FROM receipts WHERE kind IN ('vote', 'choke')`);
      return r?.ts != null ? utcDay(Number(r.ts)) : null;
    } catch {
      return null;
    }
  },

  async receiptPublic(kind: "pump" | "choke" | "submit", rid: number): Promise<PublicReceipt | null> {
    if (!Number.isInteger(rid)) return null;
    const r = await first<ReceiptRow>(
      `SELECT * FROM receipts WHERE seq = ? AND kind = ? AND kind IN ('vote', 'choke', 'submit')`,
      rid,
      kind === "pump" ? "vote" : kind
    );
    return r ? toPublic(r) : null;
  },

  /** Flat receipt URLs carry no kind — resolve it off the ledger (same
   *  allowlist; whitelisted projection so nothing private leaks). */
  async receiptPublicById(rid: number): Promise<PublicReceipt | null> {
    if (!Number.isInteger(rid)) return null;
    const r = await first<ReceiptRow>(`SELECT * FROM receipts WHERE seq = ? AND kind IN ('vote', 'choke', 'submit')`, rid);
    return r ? toPublic(r) : null;
  },

  async receiptsPublicCount(): Promise<number> {
    const r = await first<{ n: number }>(
      `SELECT COUNT(*) AS n FROM receipts WHERE kind IN ('vote', 'choke') AND COALESCE(msg, '') <> ''`
    );
    return Number(r?.n ?? 0);
  },

  /** SEO/RSS projection — the same whitelist as receiptPublic. */
  async receiptsPublicPage(offsetRows = 0, limit = 10000): Promise<PublicReceiptRow[]> {
    const rows = await all<ReceiptRow>(
      `SELECT * FROM receipts WHERE kind IN ('vote', 'choke', 'submit') ORDER BY seq DESC LIMIT ? OFFSET ?`,
      Math.max(1, Math.min(Math.floor(limit) || 10000, 10000)),
      Math.max(0, Math.floor(offsetRows) || 0)
    );
    return rows.map((r) => ({
      seq: Number(r.seq),
      kind: r.kind as PublicReceiptRow["kind"],
      project_id: r.project_id,
      ts: Number(r.ts),
      tier: r.tier ?? "",
      amount_cents: Number(r.amount ?? 0),
      msg: r.msg ?? "",
      who: whoOf(r),
    }));
  },

  async receiptSeqForProof(proof: string): Promise<number | null> {
    const r = await first<{ seq: number }>(`SELECT seq FROM receipts WHERE kind = 'choke' AND dedupe = ?`, proof);
    return r ? Number(r.seq) : null;
  },

  /** Choke captcha step 1: a small sum/product with four options. */
  async newChallenge(): Promise<{ challengeId: string; question: string; options: number[] }> {
    const a = 2 + randomInt(10);
    const b = 2 + randomInt(10);
    const mult = randomInt(10) < 3;
    const ans = mult ? a * b : a + b;
    const opts = [ans];
    while (opts.length < 4) {
      const v = ans + (1 + randomInt(6)) * (randomInt(2) ? -1 : 1);
      if (v >= 0 && !opts.includes(v)) opts.push(v);
    }
    for (let i = opts.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    const id = crypto.randomUUID();
    const now = nowMs();
    const d = db();
    await d.batch([
      d.prepare(`DELETE FROM choke_challenges WHERE expires_at < ?`).bind(now),
      d.prepare(`INSERT INTO choke_challenges (id, answer, expires_at) VALUES (?, ?, ?)`).bind(id, ans, now + 120_000),
    ]);
    return { challengeId: id, question: mult ? `${a} × ${b}` : `${a} + ${b}`, options: opts };
  },

  /** Step 2: the challenge dies in the statement that reads it (right or
   *  wrong — no replays, no second guesses); a right answer mints a
   *  single-use 5-minute proof. */
  async verifyChallenge(challengeId: string, answer: number): Promise<string> {
    const now = nowMs();
    const d = db();
    const [, hit] = await d.batch([
      d.prepare(`DELETE FROM choke_proofs WHERE expires_at < ?`).bind(now),
      d.prepare(`DELETE FROM choke_challenges WHERE id = ? RETURNING answer, expires_at`).bind(challengeId),
    ]);
    const ch = hit.results[0] as { answer: number; expires_at: number } | undefined;
    if (!ch || Number(ch.expires_at) <= now || Number(ch.answer) !== answer) return "";
    const proof = crypto.randomUUID();
    await run(`INSERT INTO choke_proofs (proof, expires_at) VALUES (?, ?)`, proof, now + 300_000);
    return proof;
  },

  /** Step 3: burn the proof, take the per-IP cooldown slot, mint the
   *  receipt (its live event comes from the trigger). */
  async consumeChoke(
    proof: string,
    projectId: string,
    ip: string,
    cooldownSec: number,
    clientId = "",
    opts: { msg?: string; twHandle?: string; twId?: string; rating?: number; showIdentity?: boolean; uid?: string } = {}
  ): Promise<{ ok: boolean; code?: string; url?: string; retryAfter?: number; rid?: number }> {
    const now = nowMs();
    const burnt = await first(`DELETE FROM choke_proofs WHERE proof = ? AND expires_at > ? RETURNING proof`, proof, now);
    if (!burnt) return { ok: false, code: "hands" };

    const h = ipHash(ip);
    // fresh slot, or refresh an EXPIRED one; a live slot doesn't match → tired
    const slot = await first<{ until: number }>(
      `INSERT INTO choke_cooldowns (ip_hash, until) VALUES (?1, ?2)
       ON CONFLICT (ip_hash) DO UPDATE SET until = excluded.until WHERE choke_cooldowns.until <= ?3
       RETURNING until`,
      h,
      now + cooldownSec * 1000,
      now
    );
    if (!slot) {
      const live = await first<{ until: number }>(`SELECT until FROM choke_cooldowns WHERE ip_hash = ?`, h);
      return { ok: false, code: "tired", retryAfter: Math.max(1, Math.ceil((Number(live?.until ?? now) - now) / 1000)) };
    }

    const show = opts.showIdentity ? 1 : 0;
    const handle = (opts.twHandle ?? "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 32) || null;
    const rating = opts.rating && opts.rating >= 1 && opts.rating <= 5 ? Math.round(opts.rating) : null;
    const uid = !show && ANON_UID.test(opts.uid ?? "") ? opts.uid! : null;
    const r = await first<{ seq: number }>(
      `INSERT INTO receipts (kind, project_id, ip_hash, sub, dedupe, n, msg, rating, show, tw_handle, uid, client)
       VALUES ('choke', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING RETURNING seq`,
      projectId,
      h,
      (opts.twId ?? "").trim() || null,
      proof,
      cleanMsg(opts.msg, true),
      rating,
      show,
      handle,
      uid,
      clientId || null
    );
    if (!r) return { ok: false, code: "hands" };
    return { ok: true, url: `https://${projectId}`, rid: Number(r.seq) };
  },

  async donorBoard(limit = 100) {
    return all<{
      rank: number;
      donor_key: string;
      who: string;
      total_cents: number;
      votes: number;
      last_tier: string;
      last_ts: number;
    }>(
      `SELECT ROW_NUMBER() OVER (ORDER BY total_cents DESC, last_ts ASC) AS rank,
              donor_key, COALESCE(NULLIF(display, ''), donor_key) AS who,
              total_cents, votes, last_tier, last_ts
       FROM donors ORDER BY total_cents DESC, last_ts ASC LIMIT ?`,
      Math.max(1, Math.min(Math.floor(limit) || 100, 500))
    );
  },

  async donorPage(key: string): Promise<{
    donor: { donorKey: string; who: string; totalCents: number; votes: number; lastTier: string; lastTs: number } | null;
    donations: { rid?: number; projectId: string; amountCents: number; tier: string; ts: number }[];
  }> {
    const d = db();
    const [donor, rows] = await d.batch([
      d.prepare(`SELECT * FROM donors WHERE donor_key = ?`).bind(key),
      d
        .prepare(
          `SELECT seq, project_id, amount, tier, ts FROM receipts
           WHERE kind = 'vote' AND (uid = ?1 OR (uid IS NULL AND name = ?1))
           ORDER BY seq DESC LIMIT 500`
        )
        .bind(key),
    ]);
    const dn = donor.results[0] as
      | { donor_key: string; display: string; total_cents: number; votes: number; last_tier: string; last_ts: number }
      | undefined;
    return {
      donor: dn
        ? {
            donorKey: dn.donor_key,
            who: dn.display || dn.donor_key,
            totalCents: Number(dn.total_cents),
            votes: Number(dn.votes),
            lastTier: dn.last_tier,
            lastTs: Number(dn.last_ts),
          }
        : null,
      donations: (rows.results as { seq: number; project_id: string; amount: number; tier: string | null; ts: number }[]).map(
        (r) => ({ rid: Number(r.seq), projectId: r.project_id, amountCents: Number(r.amount), tier: r.tier ?? "", ts: Number(r.ts) })
      ),
    };
  },

  /** Session-owned listings for the /projects console page. */
  async myProjects(sub: string, page = 1, per = 10) {
    const n = clampPer(per, 50);
    const d = db();
    const [count, rows] = await d.batch([
      d
        .prepare(
          `SELECT COUNT(*) AS n FROM receipts r JOIN projects p ON p.id = r.project_id
           WHERE r.kind = 'submit' AND r.sub = ?`
        )
        .bind(sub),
      d
        .prepare(
          `SELECT r.seq AS rid, r.ts, p.id, p.name, p.domain, p.tagline, p.emoji AS icon,
                  COALESCE(s.usd_cents, 0) AS usdCents, COALESCE(s.votes, 0) AS votes,
                  COALESCE(s.chokes, 0) AS chokes, COALESCE(s.views, 0) AS views
           FROM receipts r JOIN projects p ON p.id = r.project_id
           LEFT JOIN project_stats s ON s.project_id = p.id
           WHERE r.kind = 'submit' AND r.sub = ?
           ORDER BY r.ts DESC, r.seq DESC LIMIT ? OFFSET ?`
        )
        .bind(sub, n, (clampPage(page) - 1) * n),
    ]);
    const total = countOf(count);
    const pages = pageCount(total, n);
    return {
      total,
      pages,
      page: Math.min(clampPage(page), pages),
      rows: rows.results as {
        rid: number; ts: number;
        id: string; name: string; domain: string;
        tagline: string; icon: string;
        usdCents: number; votes: number; chokes: number; views: number;
      }[],
    };
  },

  /** A project's pumpers, ranked by their total pumped. */
  async projectDonors(project: string, page = 1, per = 10): Promise<
    Paged<{
      rank: number; dkey: string; who: string;
      totalCents: number; votes: number; tier: string; donations: number; lastTs: number;
    }>
  > {
    const n = clampPer(per, 50);
    const p = clampPage(page);
    const rows = await all<{
      dkey: string; donations: number; total_cents: number | null; votes: number | null;
      last_tier: string | null; last_ts: number | null; display: string | null;
    }>(
      `SELECT k.dkey, k.donations, d.total_cents, d.votes, d.last_tier, d.last_ts, d.display
       FROM (
         SELECT COALESCE(uid, CASE WHEN name GLOB '@?*' THEN name END) AS dkey, COUNT(*) AS donations
         FROM receipts WHERE kind = 'vote' AND project_id = ?
         GROUP BY 1
       ) k
       LEFT JOIN donors d ON d.donor_key = k.dkey
       WHERE k.dkey IS NOT NULL
       ORDER BY COALESCE(d.total_cents, 0) DESC, d.last_ts ASC`,
      project
    );
    const ranked = rows.map((r, i) => ({
      rank: i + 1,
      dkey: r.dkey,
      who: r.display || r.dkey,
      totalCents: Number(r.total_cents ?? 0),
      votes: Number(r.votes ?? 0),
      tier: r.last_tier ?? "",
      donations: Number(r.donations),
      lastTs: Number(r.last_ts ?? 0),
    }));
    return { total: ranked.length, pages: pageCount(ranked.length, n), page: p, rows: ranked.slice((p - 1) * n, p * n) };
  },

  /** A project's public receipt history (pumps, chokes, its listing). */
  async projectHistory(project: string, page = 1, per = 10): Promise<
    Paged<{
      rid?: number;
      kind: "vote" | "choke" | "submit"; ts: number; who: string;
      dkey: string; uid?: string; tier: string; amountCents: number;
      msg?: string; rating?: number;
    }>
  > {
    const n = clampPer(per, 50);
    const p = clampPage(page);
    const d = db();
    const where = `project_id = ? AND kind IN ('vote', 'choke', 'submit')`;
    const [count, rows] = await d.batch([
      d.prepare(`SELECT COUNT(*) AS n FROM receipts WHERE ${where}`).bind(project),
      d.prepare(`SELECT * FROM receipts WHERE ${where} ORDER BY ts DESC, seq DESC LIMIT ? OFFSET ?`).bind(project, n, (p - 1) * n),
    ]);
    const total = countOf(count);
    const list = rows.results as ReceiptRow[];
    return {
      total,
      pages: pageCount(total, n),
      page: p,
      rows: receiptRows(list).map((r, i) => ({
        ...r,
        kind: list[i].kind as "vote" | "choke" | "submit",
        who: whoOf(list[i]),
        dkey: "",
      })),
    };
  },

  /** Pumper-page receipt history — one key's receipts, newest first. */
  async donorReceipts(key: string, page = 1, per = 20): Promise<
    Paged<{
      rid?: number;
      kind: "vote";
      projectId: string;
      ts: number;
      tier: string;
      amountCents: number;
      msg?: string;
      rating?: number;
    }>
  > {
    const n = clampPer(per, 50);
    const p = clampPage(page);
    const handle = key.replace(/^@/, "");
    let where: string;
    let arg: string;
    if (ANON_UID.test(key)) {
      where = `uid = ? AND kind IN ('vote', 'submit')`;
      arg = key;
    } else if (/^[A-Za-z0-9_]{1,15}$/.test(handle)) {
      where = `kind = 'vote' AND name = ?`;
      arg = `@${handle}`;
    } else {
      return { total: 0, pages: 1, page: p, rows: [] };
    }
    const d = db();
    const [count, rows] = await d.batch([
      d.prepare(`SELECT COUNT(*) AS n FROM receipts WHERE ${where}`).bind(arg),
      d.prepare(`SELECT * FROM receipts WHERE ${where} ORDER BY ts DESC, seq DESC LIMIT ? OFFSET ?`).bind(arg, n, (p - 1) * n),
    ]);
    const total = countOf(count);
    const list = rows.results as ReceiptRow[];
    return {
      total,
      pages: pageCount(total, n),
      page: p,
      rows: receiptRows(list).map((r, i) => ({ ...r, kind: list[i].kind as "vote" })),
    };
  },

  /** Session-owned account history — every pump/choke/listing receipt this
   *  account minted (anonymous ones included), newest first. */
  async accountReceipts(sub: string, page = 1, per = 20, q = ""): Promise<
    Paged<{
      rid?: number;
      kind: "vote" | "choke" | "submit";
      projectId: string;
      ts: number;
      uid?: string;
      tier: string;
      amountCents: number;
      msg?: string;
      rating?: number;
    }>
  > {
    const n = clampPer(per, 50);
    const p = clampPage(page);
    const where = `sub = ?1 AND kind IN ('vote', 'choke', 'submit') AND ${Q_FILTER}`;
    const d = db();
    const [count, rows] = await d.batch([
      d.prepare(`SELECT COUNT(*) AS n FROM receipts WHERE ${where}`).bind(sub, q ?? ""),
      d.prepare(`SELECT * FROM receipts WHERE ${where} ORDER BY ts DESC, seq DESC LIMIT ?3 OFFSET ?4`).bind(sub, q ?? "", n, (p - 1) * n),
    ]);
    const total = countOf(count);
    const list = rows.results as ReceiptRow[];
    return {
      total,
      pages: pageCount(total, n),
      page: p,
      rows: receiptRows(list).map((r, i) => ({ ...r, kind: list[i].kind as "vote" | "choke" | "submit" })),
    };
  },

  /**
   * List a project. One batch: the insert carries the board-size cap in its
   * WHERE, and the listing receipt (dedupe = project id, so exactly one per
   * project) mints the rid + live event via trigger.
   */
  async submitProject(input: SubmitInput & { uid?: string; sub?: string }): Promise<{ ok: boolean; error?: string; rid?: number }> {
    const d = db();
    const [proj, rec] = await d.batch([
      d
        .prepare(
          `INSERT INTO projects (id, name, domain, tagline, emoji)
           SELECT ?1, ?2, ?1, ?3, ?4 WHERE (SELECT COUNT(*) FROM projects) < ?5
           ON CONFLICT DO NOTHING RETURNING id`
        )
        .bind(input.id, input.name, input.tagline ?? "", input.icon || "package", MAX_PROJECTS),
      d
        .prepare(
          `INSERT INTO receipts (kind, project_id, sub, dedupe, n, msg, name, uid)
           SELECT 'submit', ?1, ?2, ?1, 1, ?3, ?4, ?5
           WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?1)
           ON CONFLICT DO NOTHING RETURNING seq`
        )
        .bind(
          input.id,
          (input.sub ?? "").slice(0, 32) || null,
          (input.tagline ?? "").trim().slice(0, 160) || null,
          input.name.slice(0, 16) || null,
          ANON_UID.test(input.uid ?? "") ? input.uid! : null
        ),
    ]);
    if (!proj.results.length) {
      return (await this.projectExists(input.id))
        ? { ok: false, error: "already on the board" }
        : { ok: false, error: "board is full" };
    }
    const seq = (rec.results[0] as { seq?: number } | undefined)?.seq;
    return { ok: true, rid: seq != null ? Number(seq) : undefined };
  },
};
