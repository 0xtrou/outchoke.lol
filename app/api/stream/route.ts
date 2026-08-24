import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Serverless functions can't hold sockets forever — EventSource on the client
// reconnects automatically with its cursor, so a 60s cycle is seamless.
export const maxDuration = 60;

// Adaptive cadence: poll fast while events flow, relax once the connection
// has been quiet for a while. Idle connections (most of a launch-day crowd
// most of the time) cut Redis read volume ~3x.
const ACTIVE_POLL_MS = 900;
const IDLE_POLL_MS = 2500;
const IDLE_AFTER_ROUNDS = 8; // ~7s without events → idle cadence
const VIEWER_MS = 10_000;
const HEARTBEAT_MS = 15_000;

/**
 * SSE stream: server polls the shared event feed (Redis in prod) and pushes
 * new events the moment they appear; client never misses anything thanks to
 * its `since` cursor on reconnect.
 */
export async function GET(req: Request) {
  // Each serverless instance needs its own demo generator running (demo mode
  // is in-memory per instance) — without this the stream instance serves an
  // empty feed and the client never sees live activity.
  await store.ensureInit();
  const url = new URL(req.url);
  const since = Number(url.searchParams.get("since") ?? 0);
  const clientId = sanitizeClientId(url.searchParams.get("clientId") ?? "");
  let cursor = Number.isFinite(since) ? since : Date.now() * 1024;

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

          const events = await store.readEvents(cursor);
          for (const e of events) {
            cursor = Math.max(cursor, e.ts);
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
