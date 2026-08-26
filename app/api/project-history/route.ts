import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Per-project pump+choke history slice, newest first. Pump identities are
 *  pre-truncated server-side (handle / truncated pumper); chokes are anon. */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("phistory", ip, 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const url = new URL(req.url);
  const project = url.searchParams.get("project") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  if (!/^[a-z0-9][a-z0-9.-]{0,100}$/i.test(project)) {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  try {
    const data = await store.projectHistory(project, page, 10);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[project-history]", err);
    return Response.json({ total: 0, pages: 1, page: 1, rows: [] });
  }
}
