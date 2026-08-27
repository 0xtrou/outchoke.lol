import type { Project, Totals } from "./types";

export interface SeedEntry {
  project: Project;
  totals: Totals;
}

/**
 * Static day-one board — mirrors supabase/seed.sql. Used ONLY as a
 * render-time fallback when the board fetch fails (SSR metadata, OG
 * images, sitemap). Not a data source: runtime truth is Postgres.
 */
const RAW_SEED: SeedEntry[] = [
  {
    project: {
      id: "outchoke.lol",
      name: "OUTCHOKE",
      domain: "outchoke.lol",
      tagline: "the house. ranks the wave. dethrone us.",
      icon: "hand",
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
      tagline: "the OG that started the wave. we all live in its shadow.",
      icon: "flag",
      createdAt: 1,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outrank.lol",
      name: "OUTRANK",
      domain: "outrank.lol",
      tagline: "rank things. get ranked. cope?",
      icon: "chart",
      createdAt: 2,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "mapbid.lol",
      name: "MAPBID",
      domain: "mapbid.lol",
      tagline: "maps, but make it bidding. one pump per country.",
      icon: "map",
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
      icon: "brain",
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
      icon: "chart",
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
      icon: "trophy",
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
      icon: "archive",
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
      icon: "archive",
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
      icon: "medal",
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
      icon: "sparkles",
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
      icon: "badge-dollar",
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
      icon: "landmark",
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
      icon: "rotate",
      createdAt: 13,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "lolrouter.lol",
      name: "LOLROUTER",
      domain: "lolrouter.lol",
      tagline: "routing the wave, live.",
      icon: "map",
      createdAt: 14,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
  {
    project: {
      id: "outbidstats.lol",
      name: "BIDSTATS",
      domain: "outbidstats.lol",
      tagline: "counting other people's pumps.",
      icon: "chart",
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
      icon: "gamepad",
      createdAt: 16,
    },
    totals: { usdCents: 0, votes: 0, clicks: 0 },
  },
];

export const MAX_PROJECTS = 96;
export const SEED: SeedEntry[] = RAW_SEED;
