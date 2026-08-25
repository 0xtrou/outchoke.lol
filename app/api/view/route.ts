import { countView, ipFromHeaders } from "@/lib/views";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Feed slide impressions: the client reports a dwell on a slide; the
 * 30-min per-IP+project dedupe inside countView keeps it honest — swiping
 * back and forth can't inflate, a fresh visitor always counts.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("viewimp", ip, 60, 60))) {
    return new Response(null, { status: 429 });
  }
  let projectId = "";
  try {
    ({ projectId = "" } = (await req.json()) as { projectId?: string });
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  if (!/^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]+)+$/i.test(projectId)) {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  await countView(projectId, ip);
  return new Response(null, { status: 204 });
}
