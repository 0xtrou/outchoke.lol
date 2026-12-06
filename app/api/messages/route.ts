import { all } from "@/lib/db/d1";

export const dynamic = "force-dynamic";

const KINDS = new Set(["pump", "choke"]);
const EMPTY = { messages: [] as { id: number; text: string }[] };

/**
 * Randomize-button feed: up to 20 lore-deck prompts (id + text) for one kind.
 * Clients submit the id; servers re-resolve text via lib/messages.ts.
 * Reads fail open — an empty list beats a 500 on the CDN edge.
 */
export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind") ?? "";
  if (!KINDS.has(kind)) {
    return Response.json({ error: "kind must be pump or choke" }, { status: 400 });
  }
  try {
    const rows = await all<{ id: number; text: string }>(
      `SELECT id, text FROM prompt_messages WHERE kind = ? ORDER BY RANDOM() LIMIT 20`,
      kind
    );
    const messages = rows
      .filter((r) => Number.isInteger(r?.id) && r?.text)
      .map((r) => ({ id: r.id, text: String(r.text) }));
    return Response.json(
      { messages },
      { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (err) {
    console.error("[messages]", err);
    return Response.json(EMPTY);
  }
}
