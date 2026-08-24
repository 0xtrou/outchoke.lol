import { randomUUID } from "node:crypto";
import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { cmd, redisEnabled } from "@/lib/redis";

export const dynamic = "force-dynamic";

/**
 * CHOKE — the counter-action to voting. Pushes a project's $/choke price
 * DOWN, but it is never free: solve a server-verified captcha, confirm the
 * consequences, get bounced to the victim's site, the app reloads, and the
 * same IP is locked out for 30s. Chokes credit ONLY through this route.
 *
 * GET  → math challenge (single-use, 2min TTL)
 * POST → {projectId, proof} — proof from /api/choke/verify, one-time,
 *        then cooldown check + credit exactly one choke
 */

const CHALLENGE_TTL_SEC = 120;
const COOLDOWN_SEC = 30;

// Dev/demo fallback when Redis isn't configured (mirrors lib/store's
// globalThis singleton pattern so dev-mode module duplication shares it).
// Shape shared with /api/choke/verify — keep in sync.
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

export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("chokequiz", ip, 30, 60))) {
    return Response.json({ error: "easy, turbo" }, { status: 429 });
  }
  const a = 2 + Math.floor(Math.random() * 10);
  const b = 2 + Math.floor(Math.random() * 10);
  const mult = Math.random() < 0.3;
  const answer = mult ? a * b : a + b;
  const question = mult ? `${a} × ${b}` : `${a} + ${b}`;

  // four options: the answer + three plausible-looking wrong ones
  const opts = new Set<number>([answer]);
  while (opts.size < 4) {
    const delta = (1 + Math.floor(Math.random() * 6)) * (Math.random() < 0.5 ? -1 : 1);
    const cand = answer + delta;
    if (cand >= 0) opts.add(cand);
  }

  const id = randomUUID();
  if (redisEnabled) {
    await cmd(["SETEX", `chokecap:${id}`, String(CHALLENGE_TTL_SEC), String(answer)]);
  } else {
    if (mem.challenges.size > 500) {
      const now = Date.now();
      for (const [k, v] of mem.challenges) if (v.exp < now) mem.challenges.delete(k);
    }
    mem.challenges.set(id, { answer, exp: Date.now() + CHALLENGE_TTL_SEC * 1000 });
  }

  return Response.json(
    { challengeId: id, question: `${question} = ?`, options: [...opts].sort(() => Math.random() - 0.5) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  let body: { projectId?: string; proof?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const { projectId, proof } = body;
  if (!projectId || typeof projectId !== "string" || !proof || typeof proof !== "string") {
    return Response.json({ error: "bad body" }, { status: 400 });
  }

  // Consume the one-time proof — a single solved captcha can only ever
  // credit a single choke.
  let valid = false;
  if (redisEnabled) {
    valid = Number(await cmd(["GETDEL", `chokeproof:${proof}`])) === 1;
  } else {
    const exp = mem.proofs.get(proof);
    mem.proofs.delete(proof);
    valid = !!exp && exp > Date.now();
  }
  if (!valid) {
    return Response.json({ error: "prove ur hands first" }, { status: 401 });
  }

  try {
    if (!(await store.projectExists(projectId))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }

    // Per-IP cooldown, server-enforced. NX = only the first choke in the
    // window wins; everyone else waits out the timer.
    let locked = false;
    let retryAfter = 0;
    if (redisEnabled) {
      const res = await cmd(["SET", `choke:cd:${ip}`, "1", "EX", String(COOLDOWN_SEC), "NX"]);
      locked = res !== "OK";
      if (locked) {
        const ttl = await cmd(["TTL", `choke:cd:${ip}`]);
        retryAfter = Math.max(1, Number(ttl ?? COOLDOWN_SEC));
      }
    } else {
      const until = mem.cooldown.get(ip);
      retryAfter = until ? Math.ceil((until - Date.now()) / 1000) : 0;
      if (retryAfter > 0) {
        locked = true;
      } else {
        mem.cooldown.set(ip, Date.now() + COOLDOWN_SEC * 1000);
      }
    }
    if (locked) {
      return Response.json(
        { error: `hands are tired. ${retryAfter}s till the next choke`, retryAfter },
        { status: 429 }
      );
    }

    await store.addClicks(projectId, 1, false, ip);
    return Response.json(
      { ok: true, url: `https://${projectId}`, cooldown: COOLDOWN_SEC },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[choke]", err);
    return Response.json({ error: "choke failed" }, { status: 500 });
  }
}
