import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";
import type { LiveEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Serverless functions can't hold sockets forever — EventSource on the client
// reconnects automatically with its cursor, so a 60s cycle is seamless.
export const maxDuration = 60;

// Adaptive cadence: poll fast while events flow, relax once the connection
// has been quiet for a while. Idle connections (most of a launch-day crowd
// most of the time) cut database read volume ~3x.
const ACTIVE_POLL_MS = 900;
const IDLE_POLL_MS = 2500;
const IDLE_AFTER_ROUNDS = 8; // ~7s without events → idle cadence
const VIEWER_MS = 10_000;
const HEARTBEAT_MS = 15_000;

// Per-instance event micro-cache: every SSE connection on one lambda converges
// to the same cursor inside the same poll window — sharing one read_events RPC
// across them cuts DB read volume ~N× under concurrent viewers.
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
 * SSE stream: server polls the events feed and pushes new rows the moment
 * they appear; the client never misses anything thanks to its numeric
 * `since` cursor (last event id) on reconnect.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const since = Number(url.searchParams.get("since") ?? 0);
  const clientId = sanitizeClientId(url.searchParams.get("clientId") ?? "");
  let cursor = Number.isFinite(since) && since >= 0 ? since : 0;

  // Abortable sleep: client disconnects wake the loop immediately instead of
  // after the remainder of the poll interval.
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

      send(`retry: 3000\n\n`);
      send(`event: hello\ndata: ${JSON.stringify({ type: "hello", ts: cursor })}\n\n`);

      let lastViewerTouch = 0;
      let lastHeartbeat = 0;
      let idleRounds = 0;

      try {
        while (!closed) {
          const now = Date.now();

          if (clientId && now - lastViewerTouch > VIEWER_MS) {
            lastViewerTouch = now;
            const viewers = await store.touchViewers(clientId);
            send(`data: ${JSON.stringify({ id: `v-${now}`, ts: now, type: "viewers", viewers })}\n\n`);
          }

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

          await sleep(idleRounds >= IDLE_AFTER_ROUNDS ? IDLE_POLL_MS : ACTIVE_POLL_MS);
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
