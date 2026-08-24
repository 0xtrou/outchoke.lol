import { store } from "@/lib/store";
import { sanitizeClientId } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Polling fallback for /api/stream (used automatically by the client when
 * SSE drops). `since` is the last-seen event cursor.
 */
export async function GET(req: Request) {
  try {
    // See /api/stream: demo-mode activity lives per-instance — make sure
    // this instance's generator is running before reading the feed.
    await store.ensureInit();
    const url = new URL(req.url);
    const since = Number(url.searchParams.get("since") ?? 0);
    const clientId = sanitizeClientId(url.searchParams.get("clientId") ?? "");
    const events = await store.readEvents(Number.isFinite(since) ? since : 0);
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
