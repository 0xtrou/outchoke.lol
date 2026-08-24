import { randomUUID } from "node:crypto";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { cmd, redisEnabled } from "@/lib/redis";

export const dynamic = "force-dynamic";

/**
 * Step 2 of the choke flow: verify the captcha answer, issue a single-use
 * proof token (60s TTL). The credit call (POST /api/choke) accepts ONLY a
 * fresh proof — the riddle itself is consumed here, so a correct answer
 * can't be replayed and a wrong one burns the attempt.
 */

const PROOF_TTL_SEC = 60;

const mem = ((globalThis as Record<string, unknown>).__chokeMem ?? {
  challenges: new Map<string, { answer: number; exp: number }>(),
  cooldown: new Map<string, number>(),
  proofs: new Map<string, number>(),
}) as {
  challenges: Map<string, { answer: number; exp: number }>;
  cooldown: Map<string, number>;
  proofs: Map<string, number>;
};
(globalThis as Record<string, unknown>).__chokeMem = mem;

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

  let expected: number | null = null;
  if (redisEnabled) {
    expected = Number((await cmd(["GETDEL", `chokecap:${challengeId}`])) ?? null);
  } else {
    const c = mem.challenges.get(challengeId);
    mem.challenges.delete(challengeId);
    expected = c && c.exp > Date.now() ? c.answer : null;
  }
  if (expected === null || expected !== answer) {
    return Response.json({ error: "wrong" }, { status: 400 });
  }

  const proof = randomUUID();
  if (redisEnabled) {
    await cmd(["SETEX", `chokeproof:${proof}`, String(PROOF_TTL_SEC), "1"]);
  } else {
    if (mem.proofs.size > 500) mem.proofs.clear();
    mem.proofs.set(proof, Date.now() + PROOF_TTL_SEC * 1000);
  }
  return Response.json(
    { proof },
    { headers: { "Cache-Control": "no-store" } }
  );
}
