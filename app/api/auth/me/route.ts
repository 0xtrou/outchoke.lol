import { sessionFromCookieHeader } from "@/lib/session";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!s) {
    return Response.json(
      { user: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // Same profile enrichment the root layout seeds on SSR — so client-side
  // refresh() adopts the signup-grant flag too. undefined = unknown.
  let signupGrantClaimed: boolean | undefined;
  try {
    const w = await store.powerWallet(s.sub);
    signupGrantClaimed = w.claimed;
  } catch {
    /* leave unknown */
  }

  return Response.json(
    {
      user: {
        handle: s.handle,
        name: s.name ?? null,
        avatar: s.avatar ?? null,
        signupGrantClaimed,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
