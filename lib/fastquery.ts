"use client";

/**
 * FastQuery — precache-first reads. Every queryable payload lives in a
 * two-tier cache (memory → IndexedDB); readers get the cached copy
 * instantly and a background revalidation rebuilds the cache with the
 * newest data, so the NEXT read/restore/session starts from latest-known.
 *
 * WRITE DISCIPLINE (the precache DB is never spammed):
 *   • persist() enqueues into a dirty map — latest-wins per key, nothing
 *     touches disk inline.
 *   • One flush = ONE batched IndexedDB transaction, scheduled on idle
 *     (or a 4s ceiling). Burst of 100 updates per second still lands as
 *     ~one write per key per window.
 *   • Skip-if-unchanged: values are FNV-hashed (through the compute
 *     factory — off main thread); an unchanged value is never rewritten,
 *     so idle 45s polls cost zero storage ops.
 *   • Tab hidden / pagehide flushes immediately (bfcache keeps the memory
 *     tier alive anyway; this covers hard reloads + crash recovery).
 */

import { idb } from "./idb";
import { compute } from "./compute";

/** Canonical cache keys/versions for app-wide precache entries. */
export const FQ = {
  snapshotKey: "board:snapshot",
  SNAPSHOT_VER: 2,
  ohlcvKey: (projectId: string, metric: string, tf: number): string =>
    `chart:ohlcv:${projectId}:${metric}:${tf}`,
} as const;

interface Envelope<T> {
  k: string;
  ts: number;
  /** bump when a stored shape changes — old envelopes get ignored */
  ver: number;
  v: T;
}

const mem = new Map<string, Envelope<unknown>>();

// ── write coalescer ─────────────────────────────────────────────────────────

const FLUSH_CEILING_MS = 4000;
const dirty = new Map<string, { env: Envelope<unknown>; hash: number }>();
const persistedHash = new Map<string, number>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

async function hashOf(v: unknown): Promise<number> {
  try {
    return await compute.run("util:hash", v, { timeoutMs: 1000, fallback: () => fnvInline(v) });
  } catch {
    return fnvInline(v); // factory unusable AND fallback raced — just hash inline
  }
}

function fnvInline(v: unknown): number {
  let h = 0x811c9dc5;
  const s = JSON.stringify(v) ?? "";
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function flushNow(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!dirty.size) return;
  const entries = [...dirty.entries()];
  dirty.clear();
  void idb.setMany(entries.map(([k, e]) => [k, e.env])).then(() => {
    // Stamps advance only after a confirmed transaction — failed writes
    // stay "dirty" on disk-zero and re-queue on the next schedulePersist.
    for (const [k] of entries) {
      const h = lastEnqueued.get(k);
      if (h !== undefined) persistedHash.set(k, h);
    }
  });
}

/** key → latest hash queued in THIS window (also used to stamp after flush) */
const lastEnqueued = new Map<string, number>();

let listenersBound = false;
function ensureFlushListeners(): void {
  if (listenersBound || typeof document === "undefined") return;
  listenersBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushNow();
  });
  window.addEventListener("pagehide", flushNow);
}

function schedulePersist<T>(env: Envelope<T>): void {
  ensureFlushListeners();
  const k = env.k;
  void hashOf(env.v).then((h) => {
    // Only queue if THIS value differs from whatever last hit disk (or ever
    // got queued). Unchanged revalidations are pure no-ops on storage.
    if (persistedHash.get(k) === h && !dirty.has(k)) return;
    const queued = dirty.get(k);
    if (queued && queued.hash === h) return;
    lastEnqueued.set(k, h);
    dirty.set(k, { env: env as Envelope<unknown>, hash: h });
    if (!flushTimer) {
      flushTimer = setTimeout(flushNow, FLUSH_CEILING_MS);
      // Idle priority when available — writes yield fully to rendering.
      if (typeof requestIdleCallback === "function") {
        const t = flushTimer;
        clearTimeout(t);
        requestIdleCallback(() => flushNow(), { timeout: FLUSH_CEILING_MS });
      }
    }
  });
}

// ── read paths ──────────────────────────────────────────────────────────────

async function readEnvelope<T>(key: string, ver: number): Promise<Envelope<T> | null> {
  const hit = mem.get(key);
  if (hit) return hit.ver === ver ? (hit as Envelope<T>) : null;
  const stored = await idb.get<Envelope<T>>(key);
  if (!stored || stored.ver !== ver) return null;
  mem.set(key, stored);
  return stored;
}

export interface CachedFetchOpts<T> {
  /** cache schema version — bump to invalidate old shapes */
  ver?: number;
  /** age beyond which `cachedFetch` treats the cached copy as missing */
  ttl?: number;
  fetcher: () => Promise<T>;
}

/**
 * Read-through with coalesced write-back: resolves with the freshest value
 * it can get, but if a usable cached copy exists past the TTL budget it is
 * returned immediately while the network result lands in ALL tiers for next
 * time. Never throws on cache failure — only cold-miss fetcher errors do.
 */
export async function cachedFetch<T>(key: string, opts: CachedFetchOpts<T>): Promise<T> {
  const ver = opts.ver ?? 1;
  const envelope = await readEnvelope<T>(key, ver);
  const stale = !envelope || Date.now() - envelope.ts > (opts.ttl ?? Infinity);

  const pull = async (): Promise<T | null> => {
    try {
      const v = await opts.fetcher();
      const env: Envelope<T> = { k: key, ts: Date.now(), ver, v };
      mem.set(key, env);
      schedulePersist(env);
      return v;
    } catch {
      return null;
    }
  };

  if (envelope && !stale) {
    void pull(); // fresh enough to serve — rebuild quietly behind it
    return envelope.v;
  }
  if (!envelope) {
    const v = await pull(); // cold path happens once, then it's instant forever
    if (v !== null) return v;
    throw new Error(`fastquery cold miss: ${key}`);
  }
  const v = await pull();
  return v ?? envelope.v; // stale-but-present + failed revalidation → degrade
}

export interface SwrOpts<T> extends CachedFetchOpts<T> {
  onData: (v: T, source: "cache" | "network") => void;
}

/** Stale-while-revalidate variant: emits the cached copy NOW, then the
 *  rebuilt one. Prefer this for anything hydrating live UI state. */
export function swr<T>(key: string, opts: SwrOpts<T>): void {
  const ver = opts.ver ?? 1;
  void readEnvelope<T>(key, ver).then((envelope) => {
    if (envelope) opts.onData(envelope.v, "cache");
    opts
      .fetcher()
      .then((v) => {
        const env: Envelope<T> = { k: key, ts: Date.now(), ver, v };
        mem.set(key, env);
        schedulePersist(env);
        opts.onData(v, "network");
      })
      .catch(() => {
        /* offline: cached copy already emitted (or nothing we can do) */
      });
  });
}

/** Direct tier read (memory first, then IndexedDB). Null when absent/stale-version. */
export async function peek<T>(key: string, ver = 1): Promise<T | null> {
  const env = await readEnvelope<T>(key, ver);
  return env?.v ?? null;
}

/** Direct write-through into all tiers (still via the coalescer — same spam rules). */
export async function put<T>(key: string, v: T, ver = 1): Promise<void> {
  const env: Envelope<T> = { k: key, ts: Date.now(), ver, v };
  mem.set(key, env);
  schedulePersist(env);
}
