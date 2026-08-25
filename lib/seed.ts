import type { Project, Totals } from "./types";
import { TIERS } from "./tiers";

export interface SeedEntry {
  project: Project;
  totals: Totals;
}

/**
 * ── Unified seed service ──────────────────────────────────────────────────
 * Every piece of synthetic / seeded data flows through this module:
 *
 *  - `SEED` — the day-one board. Gated: empty when SEED_GENERATOR="false",
 *    which automatically sterilizes every consumer (store init, Redis
 *    ensureInit, reconcile baseline, SSR/OG/sitemap/logo/embed fallbacks,
 *    the projects-route fail-open board) with zero per-call-site checks.
 *  - `startDemoGenerator` — the fake live-activity ticker (votes/clicks/
 *    views). Also gated here; store just wires deps in.
 *
 * Gate semantics: `SEED_GENERATOR` unset or "true" → enabled (zero-config
 * demo stays alive); exactly "false" → disabled (real data only — empty
 * board until real submits/votes land).
 */
export const seedEnabled = process.env.SEED_GENERATOR !== "false";

/** Demo activity generator dependencies — structural, no import cycle. */
export interface DemoGeneratorDeps {
  projectIds(): string[];
  recordMetric(projectId: string, kind: "view" | "link" | "pump", n: number): Promise<void>;
  addClicks(projectId: string, n: number, forceEvent?: boolean): Promise<void>;
  creditVote(args: {
    projectId: string;
    amountCents: number;
    tier: string;
    name?: string;
    idempotencyKey: string;
    demo?: boolean;
  }): Promise<unknown>;
}

/**
 * Fake live-activity ticker. No-op when the seed gate is off;
 * idempotency is the caller's job.
 */
export function startDemoGenerator(deps: DemoGeneratorDeps): void {
  if (!seedEnabled) return;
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
      const ids = deps.projectIds();
      if (ids.length) {
        const projectId = pick(ids);
        const roll = Math.random();
        if (roll < 0.16) {
          const n = 1 + Math.floor(Math.random() * 24);
          deps.recordMetric(projectId, "view", n).catch((e) => console.error("[demo] metric", e));
          if (Math.random() < 0.3) deps.recordMetric(projectId, "pump", 1).catch((e) => console.error("[demo] pump", e));
        } else if (roll < 0.62) {
          const n = 1 + Math.floor(Math.random() * 9);
          deps.addClicks(projectId, n, true).catch((e) => console.error("[demo] clicks", e));
        } else {
          const tierKey = pick(tierWeights);
          const tier = TIERS.find((t) => t.key === tierKey)!;
          deps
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

/**
 * Day-one board — the real .lol wave (outbid.lol is the OG that started it
 * all; the rest are its clone dynasty). The house seeds itself $69.42 —
 * dethroning it is the whole game.
 */
const RAW_SEED: SeedEntry[] = [
  {
    project: {
      id: "outchoke.lol",
      name: "OUTCHOKE",
      domain: "outchoke.lol",
      tagline: "the house. ranks the wave. dethrone us.",
      emoji: "🫳",
      createdAt: 0,
      house: true,
    },
    totals: { usdCents: 6942, votes: 42, clicks: 1337, views: 4200, linkClicks: 69, pumpOpens: 42 },
  },
  {
    project: {
      id: "outbid.lol",
      name: "OUTBID",
      domain: "outbid.lol",
      tagline: "the OG. $100k in 48h. we all live in its shadow.",
      emoji: "🏁",
      createdAt: 1,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outrank.lol",
      name: "OUTRANK",
      domain: "outrank.lol",
      tagline: "rank things. get ranked. profit?",
      emoji: "📈",
      createdAt: 2,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "mapbid.lol",
      name: "MAPBID",
      domain: "mapbid.lol",
      tagline: "maps, but make it bidding. country #1 for $1.",
      emoji: "🗺️",
      createdAt: 3,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outbit.lol",
      name: "OUTBIT",
      domain: "outbit.lol",
      tagline: "bits in. bits out. it's only bits.",
      emoji: "🧮",
      createdAt: 4,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "uprank.lol",
      name: "UPRANK",
      domain: "uprank.lol",
      tagline: "uprank? in this economy?",
      emoji: "🆙",
      createdAt: 5,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "topapp.lol",
      name: "TOPAPP",
      domain: "topapp.lol",
      tagline: "apps compete. apps cry.",
      emoji: "🏆",
      createdAt: 6,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "lastspot.lol",
      name: "LASTSPOT",
      domain: "lastspot.lol",
      tagline: "pay to not be last. dignity sold separately.",
      emoji: "🪦",
      createdAt: 7,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "biddirectory.lol",
      name: "BIDDIR",
      domain: "biddirectory.lol",
      tagline: "a directory. with bids. obviously.",
      emoji: "📇",
      createdAt: 8,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "winbid.lol",
      name: "WINBID",
      domain: "winbid.lol",
      tagline: "everyone's a winner. some more than others.",
      emoji: "🏅",
      createdAt: 9,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "instabid.lol",
      name: "INSTABID",
      domain: "instabid.lol",
      tagline: "bid now. regret later.",
      emoji: "⚡",
      createdAt: 10,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "overbid.lol",
      name: "OVERBID",
      domain: "overbid.lol",
      tagline: "the one that goes too far. every time.",
      emoji: "💸",
      createdAt: 11,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "bidwall.lol",
      name: "BIDWALL",
      domain: "bidwall.lol",
      tagline: "a wall of bids. what did you expect.",
      emoji: "🧱",
      createdAt: 12,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outoutbid.lol",
      name: "OUTOUTBID",
      domain: "outoutbid.lol",
      tagline: "the clone of the clone of the clone.",
      emoji: "🔁",
      createdAt: 13,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "lolrouter.lol",
      name: "LOLROUTER",
      domain: "lolrouter.lol",
      tagline: "routing the wave. live prices.",
      emoji: "🧭",
      createdAt: 14,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outbidstats.lol",
      name: "BIDSTATS",
      domain: "outbidstats.lol",
      tagline: "counting other people's money.",
      emoji: "📊",
      createdAt: 15,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "thefinalboss.lol",
      name: "FINALBOSS",
      domain: "thefinalboss.lol",
      tagline: "you bid until you can't.",
      emoji: "👾",
      createdAt: 16,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
];

export const MAX_PROJECTS = 96;

export const SEED: SeedEntry[] = seedEnabled ? RAW_SEED : [];

export const DEMO_NAMES = [
  "anon",
  "gm ser",
  "degen #4",
  "0xcope",
  "ratio machine",
  "jensen's burner",
  "just vibes",
  "png enjoyer",
  "ngmi king",
  "the liquidity",
  "certified bagholder",
  "moon boy",
];
