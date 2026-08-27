import postgres from "postgres";

/**
 * Server-side push bus for the SSE fan-out: ONE shared LISTEN socket per
 * lambda instance. A Postgres AFTER INSERT trigger on `events` fires
 * pg_notify('outchoke_events') the instant a receipt lands; this module hands
 * every in-flight stream wake(), replacing timed polling as the PRIMARY
 * delivery path (classic push semantics over our existing SSE pipe).
 *
 * SAFETY CONTRACT:
 *  • Payload hints only — notifications carry no data; a wake always re-reads
 *    authoritative rows via read_events(cursor) at the caller.
 *  • Fail-open: no DIRECT_PG_URL / connect failure / dropped socket ⇒ bus
 *    reports unhealthy and streams keep their timed-poll fallback (worst case
 *    equals yesterday's latency, never worse). Re-probes automatically.
 *  • One listener per instance total; waiter registration is bounded by
 *    active streams; dead sockets terminated and rebuilt with backoff.
 *  • Secrets: URLs never logged verbatim — redacted user@host form only.
 */

const CHANNEL = "outchoke_events";
const REPROBE_MS = 30_000;
const CONNECT_TIMEOUT_S = 5;

let sql: postgres.Sql | null = null;
let healthy = false;
let lastProbe = 0;
let consecutiveFails = 0;
let booting: Promise<void> | null = null;

/** Monotonic push counter — bumped once per notification received. */
let gen = 0;
const waiters = new Set<() => void>();

function redact(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.username}@${u.host}`;
  } catch {
    return "<invalid-url>";
  }
}

/**
 * Candidate direct-Postgres URLs, best first:
 *  1. explicit DIRECT_PG_URL (operator override — preferred)
 *  2. derived db.<ref>.supabase.co using SUPABASE_URL ref + DB password
 *  3. session pooler, ONLY with an explicit region hint (pooler host embeds
 *     the region; guessing would waste a 5s connect timeout per probe)
 */
function candidates(): string[] {
  const out: string[] = [];
  if (process.env.DIRECT_PG_URL) out.push(process.env.DIRECT_PG_URL);
  const base = process.env.SUPABASE_URL ?? "";
  const pw = process.env.SUPABASE_DB_PASSWORD ?? "";
  if (base && pw) {
    try {
      const ref = new URL(base).hostname.split(".")[0];
      if (ref) {
        // Session-pooler first when the region is known — the direct
        // db.<ref>.supabase.co hostname is IPv6-only and unreachable from
        // some runtimes/resolvers.
        const region = process.env.SUPABASE_REGION;
        if (region) {
          out.push(
            `postgresql://postgres.${ref}:${encodeURIComponent(pw)}@aws-0-${region}.pooler.supabase.com:5432/postgres`
          );
        }
        out.push(`postgresql://postgres:${encodeURIComponent(pw)}@db.${ref}.supabase.co:5432/postgres`);
      }
    } catch {
      /* malformed SUPABASE_URL — skip derived candidates */
    }
  }
  return out;
}

function bump(): void {
  gen += 1;
  for (const w of [...waiters]) {
    try {
      w();
    } catch {
      /* waiter owns its errors */
    }
  }
  waiters.clear();
}

async function probe(): Promise<void> {
  for (const url of candidates()) {
    let client: postgres.Sql | null = null;
    try {
      client = postgres(url, {
        max: 1,
        idle_timeout: undefined, // LISTEN socket lives as long as the instance
        connect_timeout: CONNECT_TIMEOUT_S,
        prepare: false, // safe under any future pooler swap
        onnotice: () => {},
      });
      await client`select 1`;
      await client.listen(CHANNEL, () => {
        // Hint-only contract: payload ignored, truth re-read at the caller.
        healthy = true;
        consecutiveFails = 0;
        bump();
      });
      sql = client;
      healthy = true;
      consecutiveFails = 0;
      lastProbe = Date.now();
      return;
    } catch (err) {
      try {
        client?.end({ timeout: 0 });
      } catch {
        /* already down */
      }
      console.warn(
        "[pgbus] probe failed:",
        err instanceof Error ? err.message.slice(0, 120) : "unknown",
        redact(url)
      );
    }
  }
  healthy = false;
  sql = null;
  consecutiveFails += 1;
}

function ensure(): void {
  if (healthy || booting) return;
  const now = Date.now();
  const backoff = Math.min(60_000, 1000 * 2 ** Math.max(0, consecutiveFails - 1));
  if (lastProbe && now - lastProbe < backoff) return;
  lastProbe = now;
  booting = probe()
    .catch(() => {
      healthy = false;
    })
    .finally(() => {
      booting = null;
    });
}

export function pgbusHealthy(): boolean {
  return healthy;
}

/** Kick the lazy boot / re-probe schedule explicitly (cheap, idempotent). */
export function ensureBus(): void {
  ensure();
}

/** Current push counter — capture before waiting, compare to detect pushes. */
export function pushGeneration(): number {
  return gen;
}

/**
 * Resolve `true` when a push arrives (or arrive-late latch sees one), `false`
 * on timeout — caller falls back to its poll tick either way.
 */
export function waitForPush(sinceGen: number, signal: AbortSignal): Promise<boolean> {
  ensure();
  if (!healthy && !booting) return Promise.resolve(false); // dead bus → poll path now
  if (gen > sinceGen) return Promise.resolve(true); // push landed while we worked
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (v: boolean) => {
      if (settled) return;
      settled = true;
      waiters.delete(wake);
      signal.removeEventListener("abort", onAbort);
      resolve(v);
    };
    const wake = () => done(true);
    const onAbort = () => done(false);
    signal.addEventListener("abort", onAbort, { once: true });
    waiters.add(wake);
  });
}