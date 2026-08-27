import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";
import { pgbusHealthy, waitForPush, pushGeneration, ensureBus } from "@/lib/pgbus";
import type { LiveEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Serverless functions can't hold sockets forever — EventSource on the client
// reconnects automatically with its cursor, so a ~55s cycle is seamless.
export const maxDuration = 60;

// ── delivery modes ──────────────────────────────────────────────────────────
// PRIMARY: DB push. An AFTER INSERT trigger on `events` fires pg_notify; one
// shared LISTEN socket per instance wakes every stream instantly, which then
// drains read_events(cursor). Typical insert→frame latency ≈ single-digit ms.
//
// FALLBACK (bus unhealthy): timed polling, exactly the pre-push behavior
// (900ms hot / 2500ms idle). Never worse than yesterday.
const FALLBACK_ACTIVE_MS = 900;
const DEAD_BUS_IDLE_MS = 2500;
const IDLE_AFTER_ROUNDS = 8;
// Healthy-bus quiet wait between safety sweeps — a drift-net that ALSO bounds
// this loop when nothing is happening. Clamped by heartbeat timing below.
const QUIET_SWEEP_MS = 30_000;

const VIEWER_MS = 10_000;
const HEARTBEAT_MS = 15_000;
const MAX_LIFETIME_MS = 55_000;

// Per-instance event micro-cache: every SSE connection on one lambda converges
// to the same cursor inside the same drain window — sharing one read_events RPC
// across them cuts DB read volume ~N× under concurrent viewers (both modes).
const EVENTS_TTL_MS = 400;
let eventsCache: { since: number; at: number; rows: LiveEvent[] } | null = null;
let eventsInflight: Promise<LiveEvent[]> | null = null;

async function sharedReadEvents(since: number): Promise<LiveEvent[]> {
  if (eventsCache && eventsCache.since === since && Date.now() - eventsCache.at < EVENTS_TTL_MS) {
    return eventsCache.rows;
  }
  if (!eventsInflight) {
    eventsInflight = store
      .readEvents(since)
      .then((rows) => {
        eventsCache = { since, at: Date.now(), rows };
        return rows;
      })
      .finally(() => {
        eventsInflight = null;
      });
  }
  return eventsInflight;
}

// Boots/references the shared LISTEN singleton lazily on first stream (the
// loop's ensureBus() tick owns recovery; nothing module-level to hold here).

/**
 * SSE stream: pushes each new `events` row the moment Postgres notifies the
 * instance's LISTEN socket; falls back to timed polling whenever the push bus
 * is unavailable. The client-side `since` cursor (last event id) makes every
 * reconnect miss-proof and replay-proof either way.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const since = Number(url.searchParams.get("since") ?? 0);
  const clientId = sanitizeClientId(url.searchParams.get("clientId") ?? "");
  let cursor = Number.isFinite(since) && since >= 0 ? since : 0;

  // Abortable sleep: client disconnects wake the loop immediately instead of
  // after the remainder of the wait.
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        req.signal.removeEventListener("abort", finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      req.signal.addEventListener("abort", finish, { once: true });
    });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (payload: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          closed = true;
        }
      };
      const onAbort = () => {
        closed = true;
      };
      req.signal.addEventListener("abort", onAbort);
      const startedAt = Date.now();

      send(`retry: 3000\n\n`);
      send(`event: hello\ndata: ${JSON.stringify({ type: "hello", ts: cursor })}\n\n`);

      let lastViewerTouch = 0;
      let lastHeartbeat = 0;
      let idleRounds = 0;

      try {
        while (!closed) {
          const now = Date.now();
          if (now - startedAt > MAX_LIFETIME_MS) break; // hand off to EventSource retry
          ensureBus(); // lazy boot / backoff-retry — every tick, so the bus can recover

          if (clientId && now - lastViewerTouch > VIEWER_MS) {
            lastViewerTouch = now;
            const viewers = await store.touchViewers(clientId);
            send(`data: ${JSON.stringify({ id: `v-${now}`, ts: now, type: "viewers", viewers })}\n\n`);
          }

          // Drain whatever arrived (push wake or scheduled sweep).
          const events = await sharedReadEvents(cursor);
          for (const e of events) {
            const numericId = Number(e.id);
            if (Number.isFinite(numericId)) cursor = Math.max(cursor, numericId);
            send(`data: ${JSON.stringify(e)}\n\n`);
          }
          idleRounds = events.length ? 0 : idleRounds + 1;

          if (now - lastHeartbeat > HEARTBEAT_MS) {
            lastHeartbeat = now;
            send(`: hb ${now}\n\n`);
          }

          if (!closed) {
            if (pgbusHealthy()) {
              // Push-primary: wake on notify, bounded by the quieter of the
              // next heartbeat and the safety-sweep interval.
              const hbIn = Math.max(0, HEARTBEAT_MS - (Date.now() - lastHeartbeat));
              const quietWait = Math.min(QUIET_SWEEP_MS, Math.max(hbIn, 50));
              const genAtCall = pushGeneration();
              const pushed = await Promise.race([
                waitForPush(genAtCall, req.signal),
                sleep(quietWait),
              ]);
              if (pushed && !closed) continue; // instant re-drain (storm-safe: latch re-fires)
            } else {
              // Dead bus → yesterday's adaptive poll cadence.
              await sleep(idleRounds >= IDLE_AFTER_ROUNDS ? DEAD_BUS_IDLE_MS : FALLBACK_ACTIVE_MS);
            }
          }
        }
      } catch (err) {
        console.error("[stream]", err);
      } finally {
        req.signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
