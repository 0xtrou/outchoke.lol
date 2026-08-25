import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Step 2 of the choke flow: verify the captcha answer, issue a single-use
 * proof token. The challenge row is deleted in the same statement that
 * validates it, so a correct answer can't be replayed and a wrong one
 * burns the attempt. The credit call (POST /api/choke) accepts ONLY a
 * fresh proof.
 */

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("chokeverify", ip, 30, 60))) {
    return Response.json({ error: "easy, turbo" }, { status: 429 });
  }
  let body: { challengeId?: string; answer?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const { challengeId } = body;
  const answer = Number(body.answer);
  if (!challengeId || !Number.isFinite(answer)) {
    return Response.json({ error: "bad body" }, { status: 400 });
  }

  try {
    const proof = await store.verifyChallenge(challengeId, Math.round(answer));
    if (!proof) {
      return Response.json({ error: "wrong" }, { status: 400 });
    }
    return Response.json(
      { proof },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[choke/verify]", err);
    return Response.json({ error: "verify failed" }, { status: 500 });
  }
}
