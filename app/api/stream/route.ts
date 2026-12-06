import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";
import type { LiveEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
// Each stream lives ~55s, then closes; the client (hooks/useLive.ts,
// components/SiteTickers.tsx) reconnects with its `since` cursor, so the
// cycle is seamless and a reconnect never misses or replays an event.
export const maxDuration = 60;

// ── delivery: cursor polling over D1 ────────────────────────────────────────
// Every new receipt appends an `events` row in the same statement (receipts
// triggers). Each open stream reads `id > cursor` every POLL_MS and forwards
// what it finds. Worst-case insert→frame latency ≈ POLL_MS. See
// ARHICTECTURE.md ("Realtime") for why this beats a Durable Object fan-out
// at this scale.
const POLL_MS = 1500;

const VIEWER_MS = 10_000;
const HEARTBEAT_MS = 15_000;
const MAX_LIFETIME_MS = 55_000;

// Per-isolate event micro-cache: SSE connections served by one isolate
// converge to the same cursor inside the same poll window — sharing one read
// across them cuts D1 reads ~N× under concurrent viewers.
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

/**
 * SSE stream: forwards each new `events` row (polled by cursor). The
 * client-side `since` cursor (last event id) makes every reconnect
 * miss-proof and replay-proof.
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
  // flipped by client abort, stream cancel (Workers), or a failed enqueue
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      closed = true;
    },
    async start(controller) {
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

      try {
        while (!closed) {
          const now = Date.now();
          if (now - startedAt > MAX_LIFETIME_MS) break; // hand off to EventSource retry

          if (clientId && now - lastViewerTouch > VIEWER_MS) {
            lastViewerTouch = now;
            const viewers = await store.touchViewers(clientId);
            send(`data: ${JSON.stringify({ id: `v-${now}`, ts: now, type: "viewers", viewers })}\n\n`);
          }

          // Drain whatever arrived since the cursor.
          const events = await sharedReadEvents(cursor);
          for (const e of events) {
            const numericId = Number(e.id);
            if (Number.isFinite(numericId)) cursor = Math.max(cursor, numericId);
            send(`data: ${JSON.stringify(e)}\n\n`);
          }

          if (now - lastHeartbeat > HEARTBEAT_MS) {
            lastHeartbeat = now;
            send(`: hb ${now}\n\n`);
          }

          // A full page means more is waiting: drain again right away.
          if (!closed && events.length < 80) await sleep(POLL_MS);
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
