import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = sessionFromCookieHeader(req.headers.get("cookie"));
  return Response.json(
    { user: s ? { handle: s.handle, name: s.name ?? null, avatar: s.avatar ?? null } : null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
