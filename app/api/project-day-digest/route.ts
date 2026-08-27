import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Per-project daily recap rollup for the details page (last N UTC days). */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("pday", ip, 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const url = new URL(req.url);
  const project = url.searchParams.get("project") ?? "";
  const days = Math.min(30, Math.max(1, Number(url.searchParams.get("days") ?? 7) || 7));
  if (!/^[a-z0-9][a-z0-9.-]{0,100}$/i.test(project)) {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  try {
    const data = await store.projectDayDigest(project, days);
    return Response.json(data, {
      headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (err) {
    console.error("[project-day-digest]", err);
    return Response.json({ days: [] });
  }
}
