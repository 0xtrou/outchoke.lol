import { sessionFromCookieHeader } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = sessionFromCookieHeader(req.headers.get("cookie"));
  return Response.json(
    { user: s ? { id: s.sub, handle: s.handle, email: s.email } : null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
