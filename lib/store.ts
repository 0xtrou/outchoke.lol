/**
 * Data layer. Two interchangeable backends behind one interface:
 *
 *  - Upstash Redis (when UPSTASH_* env is set) — production, shared across
 *    serverless instances.
 *  - In-memory (demo mode) — zero-config local/dev, includes a fake activity
 *    generator so the live effects are visible without any setup.
 *
 * Rank = total USD cents. Money talks.
 */

import { cmd, pipeline, redisEnabled } from "./redis";
import { SEED, MAX_PROJECTS, DEMO_NAMES } from "./seed";
import { makeEvent, parseEvent } from "./events";
import { tierByAmountCents, TIERS } from "./tiers";
import { appendReceipt, aggregateReceipts } from "./receipts";
import { markCandlesDirty } from "./candlestore";
import type { LiveEvent, Project, RankedProject, Totals } from "./types";

const K = {
  project: (id: string) => `p:${id}`,
  ids: "p:ids",
  totals: (id: string) => `t:${id}`,
  rank: "rank:usd",
  feed: "feed",
  processed: "processed",
  clickGate: (id: string) => `clickgate:${id}`,
  viewers: "live:viewers",
  vlog: (id: string) => `vlog:${id}`,
  tlog: (id: string) => `tlog:${id}`,
};

const VIEWER_TTL_MS = 45_000;
const FEED_MAX = 300;

export interface CreditVoteArgs {
  projectId: string;
  amountCents: number;
  tier: string;
  name?: string;
  forClient?: string;
  ref?: string; // affiliate: project id that referred this vote
  idempotencyKey: string; // polar checkout id (or demo id)
  ip?: string; // recorded on the raw receipt when available
  demo?: boolean;
}

export interface CreditResult {
  ok: boolean;
  duplicate?: boolean;
  from?: number; // 0-based rank before
  to?: number; // 0-based rank after
}

export interface SubmitInput {
  name: string;
  domain: string;
  tagline: string;
  emoji: string;
}

// ── shared helpers ───────────────────────────────────────────────────────

function rankSort(a: { usdCents: number; createdAt: number }, b: { usdCents: number; createdAt: number }) {
  return b.usdCents - a.usdCents || a.createdAt - b.createdAt;
}

async function pushEvent(e: LiveEvent): Promise<void> {
  const json = JSON.stringify(e);
  if (redisEnabled) {
    await pipeline([
      ["LPUSH", K.feed, json],
      ["LTRIM", K.feed, "0", String(FEED_MAX - 1)],
    ]);
  } else {
    mem.feed.unshift(e);
    if (mem.feed.length > FEED_MAX) mem.feed.length = FEED_MAX;
  }
}

// ── in-memory backend (demo) ─────────────────────────────────────────────
// In dev each route bundle gets its own module instance — hang the state off
// globalThis so every route shares one demo store per server process.

interface MemState {
  projects: Map<string, Project>;
  totals: Map<string, Totals>;
  feed: LiveEvent[];
  processed: Set<string>;
  clickGates: Map<string, number>;
  viewers: Map<string, number>;
  voteLog: Map<string, { t: number; c: number }[]>;
  tapLog: Map<string, Map<number, number>>; // minuteTs -> taps
  demoGeneratorStarted?: boolean;
}

const g = globalThis as unknown as { __outchokeMem?: MemState };

const mem: MemState = (g.__outchokeMem ??= (() => {
  const projects = new Map<string, Project>();
  const totals = new Map<string, Totals>();
  const feed: LiveEvent[] = [];
  const processed = new Set<string>();
  const clickGates = new Map<string, number>();
  const viewers = new Map<string, number>();
  const voteLog = new Map<string, { t: number; c: number }[]>();
  const tapLog = new Map<string, Map<number, number>>();
  for (const { project, totals: t } of SEED) {
    projects.set(project.id, project);
    totals.set(project.id, { ...t });
  }
  // No synthetic chart history — charts build from REAL events only
  // (demo generator / live votes / actual taps).
  return { projects, totals, feed, processed, clickGates, viewers, voteLog, tapLog };
})());

function startDemoGenerator() {
  if (mem.demoGeneratorStarted || redisEnabled) return;
  mem.demoGeneratorStarted = true;
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const tierWeights: string[] = [
    "spice", "spice", "spice", "spice",
    "fire", "fire", "fire",
    "ice", "ice",
    "moon", "moon",
    "king",
    "whale",
  ];
  const tick = () => {
    try {
      const ids = [...mem.projects.keys()];
      if (ids.length) {
        const projectId = pick(ids);
        const roll = Math.random();
        if (roll < 0.16) {
          const n = 1 + Math.floor(Math.random() * 24);
          store.recordMetric(projectId, "view", n).catch((e) => console.error("[demo] metric", e));
          if (Math.random() < 0.3) store.recordMetric(projectId, "pump", 1).catch((e) => console.error("[demo] pump", e));
        } else if (roll < 0.62) {
          const n = 1 + Math.floor(Math.random() * 9);
          store.addClicks(projectId, n, true).catch((e) => console.error("[demo] clicks", e));
        } else {
          const tierKey = pick(tierWeights);
          const tier = TIERS.find((t) => t.key === tierKey)!;
          store
            .creditVote({
              projectId,
              amountCents: tier.amount * 100,
              tier: tier.key,
              name: pick(DEMO_NAMES),
              idempotencyKey: `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              demo: true,
            })
            .catch((e) => console.error("[demo] vote", e));
        }
      }
    } catch (err) {
      console.error("[demo] tick died", err);
    }
    setTimeout(tick, 1400 + Math.random() * 3200);
  };
  setTimeout(tick, 2500);
}

// ── store interface ──────────────────────────────────────────────────────

export const store = {
  get demo() {
    return !redisEnabled;
  },

  async ensureInit(): Promise<void> {
    if (!redisEnabled) {
      startDemoGenerator();
      return;
    }
    const seeded = (await cmd(["GET", "seed:v"])) as string | null;
    if (seeded) return;
    // SET NX would race on cold starts; a plain GET-then-write is fine —
    // worst case the seed is written twice with identical values.
    const batch: string[][] = [["SET", "seed:v", "1"]];
    for (const { project, totals } of SEED) {
      batch.push([
        "HSET",
        K.project(project.id),
        "name", project.name,
        "domain", project.domain,
        "tagline", project.tagline,
        "emoji", project.emoji,
        "createdAt", String(project.createdAt),
        "house", project.house ? "1" : "0",
      ]);
      batch.push(["SADD", K.ids, project.id]);
      batch.push([
        "HSET",
        K.totals(project.id),
        "usdCents", String(totals.usdCents),
        "votes", String(totals.votes),
        "clicks", String(totals.clicks),
      ]);
      batch.push(["ZADD", K.rank, String(totals.usdCents), project.id]);
    }
    await pipeline(batch);
  },

  async listProjects(): Promise<RankedProject[]> {
    if (!redisEnabled) {
      const rows = [...mem.projects.entries()].map(([id, p]) => {
        const t = mem.totals.get(id) ?? { usdCents: 0, votes: 0, clicks: 0 };
        return { ...p, ...t };
      });
      rows.sort(rankSort);
      return rows.map((r, i) => ({
        ...r,
        engagements: r.votes + r.clicks + (r.linkClicks ?? 0) + (r.pumpOpens ?? 0),
        rank: i + 1,
      }));
    }
    const ids = (await cmd(["SMEMBERS", K.ids])) as string[];
    if (!ids?.length) return [];
    const batch: string[][] = [];
    for (const id of ids) {
      batch.push(["HGETALL", K.project(id)]);
      batch.push([
        "HMGET",
        K.totals(id),
        "usdCents", "votes", "clicks", "refCents", "views", "linkClicks", "pumpOpens",
      ]);
    }
    const res = await pipeline(batch);
    const rows: RankedProject[] = [];
    for (let i = 0; i < ids.length; i++) {
      const raw = (res[i * 2] ?? []) as string[];
      if (!raw.length) continue;
      const obj: Record<string, string> = {};
      for (let j = 0; j < raw.length; j += 2) obj[raw[j]] = raw[j + 1];
      const t = (res[i * 2 + 1] ?? []) as string[];
      rows.push({
        id: ids[i],
        name: obj.name ?? ids[i],
        domain: obj.domain ?? ids[i],
        tagline: obj.tagline ?? "",
        emoji: obj.emoji ?? "📦",
        createdAt: Number(obj.createdAt ?? 0) || 0,
        house: obj.house === "1",
        usdCents: Number(t[0] ?? 0) || 0,
        votes: Number(t[1] ?? 0) || 0,
        clicks: Number(t[2] ?? 0) || 0,
        refCents: Number(t[3] ?? 0) || 0,
        views: Number(t[4] ?? 0) || 0,
        linkClicks: Number(t[5] ?? 0) || 0,
        pumpOpens: Number(t[6] ?? 0) || 0,
        rank: 0,
      });
    }
    rows.sort(rankSort);
    return rows.map((r, i) => ({
        ...r,
        engagements: r.votes + r.clicks + (r.linkClicks ?? 0) + (r.pumpOpens ?? 0),
        rank: i + 1,
      }));
  },

  async projectExists(id: string): Promise<boolean> {
    if (!redisEnabled) return mem.projects.has(id);
    return Boolean(await cmd(["SISMEMBER", K.ids, id]));
  },

  async countProjects(): Promise<number> {
    if (!redisEnabled) return mem.projects.size;
    return Number((await cmd(["SCARD", K.ids])) ?? 0);
  },

  /**
   * Credit a paid vote. Idempotent on `idempotencyKey` — safe across Polar
   * webhook retries. Returns rank movement so an overtake event can fire.
   */
  async creditVote(args: CreditVoteArgs): Promise<CreditResult> {
    if (!redisEnabled) {
      if (mem.processed.has(args.idempotencyKey)) return { ok: false, duplicate: true };
      mem.processed.add(args.idempotencyKey);
      const t = mem.totals.get(args.projectId);
      const p = mem.projects.get(args.projectId);
      if (!t || !p) return { ok: false };
      const before = [...mem.projects.entries()]
        .map(([id, pp]) => ({ id, usd: mem.totals.get(id)?.usdCents ?? 0, created: pp.createdAt }))
        .sort((a, b) => b.usd - a.usd || a.created - b.created);
      const from = before.findIndex((r) => r.id === args.projectId);
      t.usdCents += args.amountCents;
      t.votes += 1;
      if (args.ref && mem.projects.has(args.ref) && args.ref !== args.projectId) {
        const rt = mem.totals.get(args.ref)!;
        rt.refCents = (rt.refCents ?? 0) + args.amountCents;
      }
      const log = mem.voteLog.get(args.projectId) ?? [];
      log.push({ t: Date.now(), c: args.amountCents });
      if (log.length > 2000) log.splice(0, log.length - 2000);
      mem.voteLog.set(args.projectId, log);
      const after = [...mem.projects.entries()]
        .map(([id, pp]) => ({ id, usd: mem.totals.get(id)?.usdCents ?? 0, created: pp.createdAt }))
        .sort((a, b) => b.usd - a.usd || a.created - b.created);
      const to = after.findIndex((r) => r.id === args.projectId);
      await pushEvent(
        makeEvent({
          type: "vote",
          projectId: args.projectId,
          tier: tierByAmountCents(args.amountCents),
          amountCents: args.amountCents,
          name: args.name,
          forClient: args.forClient,
          ref: args.idempotencyKey,
          demo: args.demo,
        })
      );
      if (to < from) {
        await pushEvent(
          makeEvent({
            type: "overtake",
            projectId: args.projectId,
            from: from + 1,
            to: to + 1,
            demo: args.demo,
          })
        );
      }
      if (!args.demo) {
        await appendReceipt({
          k: "vote",
          id: args.idempotencyKey,
          projectId: args.projectId,
          tier: args.tier,
          amountCents: args.amountCents,
          name: args.name,
          ref: args.ref,
          ip: args.ip ?? "",
          ts: Date.now(),
        }).catch(() => {});
        await markCandlesDirty(args.projectId);
      }
      return { ok: true, from, to };
    }

    const isNew = Number(
      await cmd(["SADD", K.processed, `vote:${args.idempotencyKey}`])
    );
    if (!isNew) return { ok: false, duplicate: true };

    const refBatch: string[][] = [];
    if (args.ref && args.ref !== args.projectId) {
      // Only credit affiliates that actually exist on the board — a junk ref
      // must never create phantom totals keys.
      const refIsReal = Number(await cmd(["SISMEMBER", K.ids, args.ref])) === 1;
      if (refIsReal) {
        refBatch.push(["HINCRBY", K.totals(args.ref), "refCents", String(args.amountCents)]);
      }
    }
    const res = await pipeline([
      ["ZSCORE", K.rank, args.projectId],
      ["ZREVRANK", K.rank, args.projectId],
      ["HINCRBY", K.totals(args.projectId), "usdCents", String(args.amountCents)],
      ["HINCRBY", K.totals(args.projectId), "votes", "1"],
      ["RPUSH", K.vlog(args.projectId), JSON.stringify({ t: Date.now(), c: args.amountCents })],
      ["LTRIM", K.vlog(args.projectId), "-2000", "-1"],
      ["ZINCRBY", K.rank, String(args.amountCents), args.projectId],
      ["ZREVRANK", K.rank, args.projectId],
      ...refBatch,
    ]);
    const from0 = res[1] === null ? null : Number(res[1]);
    const to0 = res[7] === null ? null : Number(res[7]);

    await pushEvent(
      makeEvent({
        type: "vote",
        projectId: args.projectId,
        tier: tierByAmountCents(args.amountCents),
        amountCents: args.amountCents,
        name: args.name,
        forClient: args.forClient,
        ref: args.idempotencyKey,
        demo: args.demo,
      })
    );
    if (from0 !== null && to0 !== null && to0 < from0) {
      await pushEvent(
        makeEvent({ type: "overtake", projectId: args.projectId, from: from0 + 1, to: to0 + 1 })
      );
    }
    if (!args.demo) {
      await appendReceipt({
        k: "vote",
        id: args.idempotencyKey,
        projectId: args.projectId,
        tier: args.tier,
        amountCents: args.amountCents,
        name: args.name,
        ref: args.ref,
        ip: args.ip ?? "",
        ts: Date.now(),
      }).catch(() => {});
      await markCandlesDirty(args.projectId);
    }
    return { ok: true, from: from0 ?? undefined, to: to0 ?? undefined };
  },

  /** Passive + intent metrics: views (impressions/page loads), linkClicks
   *  (outbound), pumpOpens (gift sheet). Raw receipt + live counter; SSE
   *  echo comes from publishMetric so counters move in real time. */
  async recordMetric(projectId: string, kind: "view" | "link" | "pump", n = 1, ip = ""): Promise<void> {
    if (n < 1) return;
    const field = kind === "view" ? "views" : kind === "link" ? "linkClicks" : "pumpOpens";
    if (ip) {
      await appendReceipt({ k: "interaction", kind, projectId, ip, ts: Date.now(), n }).catch(() => {});
    }
    if (!redisEnabled) {
      const t = mem.totals.get(projectId);
      if (!t) return;
      t[field] = (t[field] ?? 0) + n;
      return;
    }
    await pipeline([["HINCRBY", K.totals(projectId), field, String(n)]]);
  },

  /** SSE echo for a recorded metric — live engagement counters. */
  async publishMetric(projectId: string, kind: "view" | "link" | "pump", n: number): Promise<void> {
    await pushEvent(makeEvent({ type: "metric", projectId, metricKind: kind, n }));
  },

  async addClicks(projectId: string, n: number, forceEvent = false, ip = ""): Promise<void> {
    const minute = Math.floor(Date.now() / 60000);
    if (ip) {
      await appendReceipt({ k: "interaction", kind: "choke", projectId, ip, ts: Date.now(), n }).catch(() => {});
      await markCandlesDirty(projectId);
    }
    if (!redisEnabled) {
      const t = mem.totals.get(projectId);
      if (!t) return;
      t.clicks += n;
      const buckets = mem.tapLog.get(projectId) ?? new Map<number, number>();
      buckets.set(minute, (buckets.get(minute) ?? 0) + n);
      mem.tapLog.set(projectId, buckets);
      const now = Date.now();
      const gate = mem.clickGates.get(projectId) ?? 0;
      if (forceEvent || now - gate > 1000) {
        mem.clickGates.set(projectId, now);
        await pushEvent(makeEvent({ type: "clicks", projectId, n }));
      }
      return;
    }
    await pipeline([
      ["HINCRBY", K.totals(projectId), "clicks", String(n)],
      ["HINCRBY", K.tlog(projectId), String(minute), String(n)],
    ]);
    const allowed = await cmd(["SET", K.clickGate(projectId), "1", "NX", "EX", "1"]);
    if (allowed === "OK" || forceEvent) {
      await pushEvent(makeEvent({ type: "clicks", projectId, n }));
    }
  },

  async readEvents(since: number): Promise<LiveEvent[]> {
    let raw: string[];
    if (!redisEnabled) {
      raw = mem.feed.map((e) => JSON.stringify(e));
    } else {
      raw = (await cmd(["LRANGE", K.feed, "0", "79"])) as string[];
    }
    const out: LiveEvent[] = [];
    for (const r of raw.slice(0, 80)) {
      const e = parseEvent(r);
      if (e && e.ts > since) out.push(e);
    }
    out.reverse(); // ascending
    return out;
  },

  async touchViewers(clientId: string): Promise<number> {
    const now = Date.now();
    if (!redisEnabled) {
      mem.viewers.set(clientId, now);
      for (const [id, seen] of mem.viewers) if (now - seen > VIEWER_TTL_MS) mem.viewers.delete(id);
      return mem.viewers.size;
    }
    const res = await pipeline([
      ["ZADD", K.viewers, String(now), clientId],
      ["ZREMRANGEBYSCORE", K.viewers, "-inf", String(now - VIEWER_TTL_MS)],
      ["ZCARD", K.viewers],
    ]);
    return Number(res[2] ?? 0);
  },

  /** Chart history: raw votes (asc, newest last), capped. */
  async readVoteLog(projectId: string): Promise<{ t: number; c: number }[]> {
    if (!redisEnabled) {
      const log = mem.voteLog?.get(projectId) ?? [];
      return log.slice(-400);
    }
    const raw = (await cmd(["LRANGE", K.vlog(projectId), "-400", "-1"])) as string[];
    const out: { t: number; c: number }[] = [];
    for (const r of raw) {
      try {
        const p = JSON.parse(r) as { t: number; c: number };
        if (p && Number.isFinite(p.t) && Number.isFinite(p.c)) out.push(p);
      } catch {
        /* skip */
      }
    }
    return out;
  },

  /** Chart history: tap counts per minute (asc), stale buckets pruned. */
  async readTapLog(projectId: string): Promise<{ t: number; c: number }[]> {
    if (!redisEnabled) {
      return [...(mem.tapLog?.get(projectId) ?? new Map<number, number>()).entries()]
        .map(([minute, n]) => ({ t: minute * 60000, c: n }))
        .sort((a, b) => a.t - b.t);
    }
    const raw = (await cmd(["HGETALL", K.tlog(projectId)])) as string[];
    const cutoff = Date.now() - 2 * 24 * 3600 * 1000;
    const out: { t: number; c: number }[] = [];
    const stale: string[] = [];
    for (let i = 0; i < raw.length; i += 2) {
      const minute = Number(raw[i]);
      const n = Number(raw[i + 1]);
      if (!Number.isFinite(minute) || !Number.isFinite(n)) continue;
      const ts = minute * 60000;
      if (ts < cutoff) stale.push(raw[i]);
      else out.push({ t: ts, c: n });
    }
    if (stale.length) {
      pipeline([["HDEL", K.tlog(projectId), ...stale]]).catch(() => {});
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  },

  /**
   * System-wide logs for the OUTCHOKE INDEX: every project's votes and taps
   * merged into two streams (for aggregate $-per-tap candles).
   */
  async readSystemLogs(): Promise<{ votes: { t: number; c: number }[]; taps: { t: number; c: number }[] }> {
    if (!redisEnabled) {
      const votes: { t: number; c: number }[] = [];
      const taps: { t: number; c: number }[] = [];
      for (const log of mem.voteLog.values()) votes.push(...log);
      for (const buckets of mem.tapLog.values()) {
        for (const [minute, n] of buckets) taps.push({ t: minute * 60000, c: n });
      }
      votes.sort((a, b) => a.t - b.t);
      taps.sort((a, b) => a.t - b.t);
      return { votes, taps };
    }
    const ids = (await cmd(["SMEMBERS", K.ids])) as string[];
    if (!ids?.length) return { votes: [], taps: [] };
    const batch: string[][] = [];
    for (const id of ids) {
      batch.push(["LRANGE", K.vlog(id), "-400", "-1"]);
      batch.push(["HGETALL", K.tlog(id)]);
    }
    const res = await pipeline(batch);
    const votes: { t: number; c: number }[] = [];
    const taps: { t: number; c: number }[] = [];
    for (let i = 0; i < ids.length; i++) {
      for (const raw of (res[i * 2] ?? []) as string[]) {
        try {
          const p = JSON.parse(raw) as { t: number; c: number };
          if (p && Number.isFinite(p.t) && Number.isFinite(p.c)) votes.push(p);
        } catch {
          /* skip */
        }
      }
      const fields = (res[i * 2 + 1] ?? []) as string[];
      for (let j = 0; j < fields.length; j += 2) {
        const minute = Number(fields[j]);
        const n = Number(fields[j + 1]);
        if (Number.isFinite(minute) && Number.isFinite(n)) {
          taps.push({ t: minute * 60000, c: n });
        }
      }
    }
    votes.sort((a, b) => a.t - b.t);
    taps.sort((a, b) => a.t - b.t);
    return { votes, taps };
  },

  /**
   * Worker entry point: fold ALL raw receipts and reconcile the public
   * totals. Final values = seed baseline + real receipts, so the $ counter
   * is exactly what was paid ( Polar receipts ) on top of the house seed.
   */
  async reconcileFromReceipts(): Promise<{ receipts: number; projects: number; corrected: number }> {
    return aggregateReceipts({
      getProjectIds: async () => {
        if (!redisEnabled) return [...mem.projects.keys()];
        return ((await cmd(["SMEMBERS", K.ids])) as string[]) ?? [];
      },
      writeTotals: async (projectId, agg) => {
        const seed = SEED.find((s) => s.project.id === projectId)?.totals;
        const usd = (seed?.usdCents ?? 0) + agg.usdCents;
        const votes = (seed?.votes ?? 0) + agg.votes;
        const clicks = (seed?.clicks ?? 0) + agg.chokes;
        if (!redisEnabled) {
          const t = mem.totals.get(projectId);
          if (!t) return false;
          t.usdCents = usd;
          t.votes = votes;
          t.clicks = clicks;
          t.views = agg.views;
          t.linkClicks = agg.linkClicks;
          t.pumpOpens = agg.pumpOpens;
          t.refCents = agg.refCents;
          return true;
        }
        await pipeline([
          [
            "HSET",
            K.totals(projectId),
            "usdCents", String(usd),
            "votes", String(votes),
            "clicks", String(clicks),
            "views", String(agg.views),
            "linkClicks", String(agg.linkClicks),
            "pumpOpens", String(agg.pumpOpens),
            "refCents", String(agg.refCents),
          ],
          ["ZADD", K.rank, String(usd), projectId],
        ]);
        return true;
      },
    });
  },

  async submitProject(input: SubmitInput): Promise<{ ok: boolean; error?: string; project?: Project }> {
    const count = await store.countProjects();
    if (count >= MAX_PROJECTS) return { ok: false, error: "wave is full. 96 max. lol." };
    if (await store.projectExists(input.domain)) {
      return { ok: false, error: "already on the board." };
    }
    const project: Project = {
      id: input.domain,
      name: input.name,
      domain: input.domain,
      tagline: input.tagline,
      emoji: input.emoji,
      createdAt: Date.now(),
    };
    if (!redisEnabled) {
      mem.projects.set(project.id, project);
      mem.totals.set(project.id, { usdCents: 0, votes: 0, clicks: 0 });
    } else {
      await pipeline([
        [
          "HSET",
          K.project(project.id),
          "name", project.name,
          "domain", project.domain,
          "tagline", project.tagline,
          "emoji", project.emoji,
          "createdAt", String(project.createdAt),
          "house", "0",
        ],
        ["SADD", K.ids, project.id],
        ["ZADD", K.rank, "0", project.id],
        ["HSET", K.totals(project.id), "usdCents", "0", "votes", "0", "clicks", "0"],
      ]);
    }
    await pushEvent(makeEvent({ type: "submit", projectId: project.id }));
    return { ok: true, project };
  },
};
