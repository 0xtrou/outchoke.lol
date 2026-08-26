import { NextResponse } from "next/server";
import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { call } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Best-effort consent evidence for chargeback defense. The device gate
 *  (components/TermsGate.tsx) stays the UX source of truth; this log is
 *  additive ONLY — it never gates any action. Every request answers
 *  {ok:true}; storage failures are swallowed by design. */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("consent", ip, 10, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }

  let v = "";
  let declined = false;
  try {
    const body: unknown = await req.json();
    if (body !== null && typeof body === "object") {
      const b = body as Record<string, unknown>;
      if (typeof b.v === "string") v = b.v.slice(0, 64);
      declined = b.d === 1 || b.d === true;
    }
  } catch {
    /* malformed body — log the derived evidence anyway */
  }

  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  const k = `${ipHash(ip)}:${session?.sub ?? ""}`;

  try {
    await call("consent_log", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ k, v, declined }),
    });
  } catch {
    /* fail-open — evidence never breaks UX */
  }
  return NextResponse.json({ ok: true });
}
