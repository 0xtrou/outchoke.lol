import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Polling fallback for /api/stream (used automatically by the client when
 * SSE drops). `since` is the last-seen event cursor.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    let since = Number(url.searchParams.get("since") ?? 0);
    // ?tail=1 anchors at the NEWEST window edge: read_events paginates
    // ascending, so since=0 returns the oldest batch once the 24h window
    // holds more than one page — history replay needs the tail instead.
    if (url.searchParams.get("tail")) {
      const maxId = await store.latestEventId().catch(() => 0);
      since = Math.max(0, Number(maxId) - 80);
    }
    const clientId = sanitizeClientId(url.searchParams.get("clientId") ?? "");
    const events = await store.readEvents(Number.isFinite(since) && since >= 0 ? since : 0);
    const viewers = clientId ? await store.touchViewers(clientId) : 0;
    return Response.json(
      { events, viewers, ts: Date.now() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[events]", err);
    return Response.json({ events: [], viewers: 0, ts: Date.now() });
  }
}
