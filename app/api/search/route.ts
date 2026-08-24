import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Full-text-ish project search: tokenized scoring over name, domain and
 * tagline. The board is small (≤96), so scoring in-memory beats maintaining
 * an FTS index — and it can never go stale.
 */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("search", ip, 120, 60))) {
    return Response.json({ error: "easy on the search" }, { status: 429 });
  }
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").toLowerCase().slice(0, 40).trim();
  if (q.length < 2) return Response.json({ results: [] });

  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
  if (!tokens.length) return Response.json({ results: [] });

  try {
    await store.ensureInit();
    const projects = await store.listProjects();
    const scored = projects
      .map((p) => {
        const name = p.name.toLowerCase();
        const bare = p.domain.replace(/\.lol$/, "").toLowerCase();
        const domain = p.domain.toLowerCase();
        const tagline = (p.tagline ?? "").toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (domain === `${t}.lol`) score += 100;
          if (bare === t) score += 90;
          if (name === t) score += 80;
          if (name.startsWith(t)) score += 50;
          if (bare.startsWith(t)) score += 40;
          if (name.includes(t)) score += 25;
          if (domain.includes(t)) score += 20;
          if (tagline.includes(t)) score += 10;
        }
        return { p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.p.rank - b.p.rank)
      .slice(0, 8)
      .map(({ p, score }) => ({
        id: p.id,
        name: p.name,
        domain: p.domain,
        emoji: p.emoji,
        tagline: p.tagline,
        rank: p.rank,
        usdCents: p.usdCents,
        score,
      }));
    return Response.json(
      { results: scored, ts: Date.now() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[search]", err);
    return Response.json({ results: [] });
  }
}
