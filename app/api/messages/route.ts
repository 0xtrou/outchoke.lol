import { rpc, supabaseEnabled } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const KINDS = new Set(["pump", "choke"]);
const EMPTY = { messages: [] as string[] };

/**
 * Randomize-button feed: up to 20 prompt-message strings for one kind.
 * Reads fail open — an empty list beats a 500 on the CDN edge.
 */
export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind") ?? "";
  if (!KINDS.has(kind)) {
    return Response.json({ error: "kind must be pump or choke" }, { status: 400 });
  }
  if (!supabaseEnabled) return Response.json(EMPTY);

  try {
    const rows = await rpc<{ txt: string }[]>("get_random_prompt", { p_kind: kind });
    return Response.json(
      { messages: Array.isArray(rows) ? rows.map((r) => String(r?.txt ?? "")) : [] },
      { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (err) {
    console.error("[messages]", err);
    return Response.json(EMPTY);
  }
}
