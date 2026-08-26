import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sanitizeClientId } from "@/lib/validate";
import { sessionFromCookieHeader } from "@/lib/session";
import { anonAlias } from "@/lib/donor";
import { rejectable, REJECT_HINT } from "@/lib/moderation";
import { after } from "next/server";
import { pingIndexNow, receiptUrl } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

/**
 * CHOKE — the counter-action to pumping. Pushes a project's $/choke price
 * DOWN, but it is never free: sign in with X, solve a server-verified
 * captcha, attach a message, confirm the consequences, get bounced to the
 * victim's site through THIS server (the 302 IS the observation point), and
 * the same IP is locked out for 30s. Chokes credit ONLY through this route.
 *
 * GET   → math challenge (single-use, 2min TTL)
 * POST  → form submit (preferred): validates session + proof + cooldown,
 *         writes the receipt, then 302s the visitor straight to the victim's
 *         site — one atomic request. JSON body accepted for tooling/tests.
 */

const COOLDOWN_SEC = 30;
const MAX_MSG_LEN = 160;

function sanitizeMsg(raw: string | null | undefined): string {
  return (raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu, "")
    .trim()
    .slice(0, MAX_MSG_LEN);
}

type ChokeOutcome =
  | { ok: true; url: string }
  | { ok: false; code: string; message: string; status: number; retryAfter?: number };

interface ChallengeOut {
  challengeId: string;
  question: string;
  options: number[];
}

export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("chokequiz", ip, 30, 60))) {
    return Response.json({ error: "easy, turbo" }, { status: 429 });
  }
  try {
    const ch = await store.newChallenge();
    return Response.json(ch satisfies ChallengeOut, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[choke] challenge", err);
    return Response.json({ error: "captcha machine broke" }, { status: 500 });
  }
}

function sanitizeRating(raw: unknown): number {
  const n = Math.round(Number(raw ?? 0));
  return n >= 1 && n <= 5 ? n : 0;
}

function wantsIdentity(raw: unknown): boolean {
  return raw === true || raw === "1" || raw === "true" || raw === "on";
}

async function runChoke(
  projectId: string,
  proof: string,
  ip: string,
  clientId: string,
  msg: string,
  handle: string,
  sub: string,
  rating: number,
  showIdentity: boolean,
  avatar: string
): Promise<ChokeOutcome> {
  if (!projectId || typeof projectId !== "string" || !proof || typeof proof !== "string") {
    return { ok: false, code: "broken", message: "bad body", status: 400 };
  }
  if (!handle || !sub) {
    return { ok: false, code: "login", message: "sign in with x first", status: 401 };
  }

  const out = await store.consumeChoke(proof, projectId, ip, COOLDOWN_SEC, clientId, {
    msg,
    twHandle: handle,
    twId: sub,
    rating,
    twAvatar: avatar,
    showIdentity,
    // anon chokes ride the stable pseudonymous tag instead of nothing
    uid: showIdentity ? "" : anonAlias(sub),
  });
  if (out.code === "tired") {
    return {
      ok: false,
      code: "tired",
      message: `hands are tired. ${out.retryAfter}s till the next choke`,
      status: 429,
      retryAfter: out.retryAfter,
    };
  }
  if (!out.ok) {
    return { ok: false, code: "hands", message: "prove ur hands first", status: 401 };
  }
  return { ok: true, url: out.url! };
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const contentType = req.headers.get("content-type") ?? "";
  const isForm = contentType.includes("form");
  let projectId = "";
  let clientId = "";
  let msg = "";
  let proof = "";
  let rating = 0;
  let show = false;

  const session = sessionFromCookieHeader(req.headers.get("cookie"));

  try {
    if (isForm) {
      const fd = await req.formData();
      projectId = String(fd.get("projectId") ?? "");
      proof = String(fd.get("proof") ?? "");
      clientId = sanitizeClientId(String(fd.get("clientId") ?? ""));
      msg = sanitizeMsg(String(fd.get("msg") ?? ""));
      rating = sanitizeRating(fd.get("rating"));
      show = wantsIdentity(fd.get("show"));
    } else {
      const body = (await req.json().catch(() => ({}))) as {
        projectId?: string;
        proof?: string;
        clientId?: string;
        msg?: string;
        rating?: number;
        show?: boolean | string;
      };
      projectId = body.projectId ?? "";
      proof = body.proof ?? "";
      clientId = sanitizeClientId(body.clientId ?? "");
      msg = sanitizeMsg(body.msg);
      rating = sanitizeRating(body.rating);
      show = wantsIdentity(body.show);
    }

    if (!msg) {
      const out: ChokeOutcome = {
        ok: false,
        code: "nomsg",
        message: "drop a message first",
        status: 400,
      };
      return finishChoke(isForm, projectId, out);
    }
    if (rejectable(msg)) {
      const out: ChokeOutcome = {
        ok: false,
        code: "vibe",
        message: REJECT_HINT,
        status: 400,
      };
      return finishChoke(isForm, projectId, out);
    }
    if (!rating) {
      const out: ChokeOutcome = {
        ok: false,
        code: "norating",
        message: "tap some stars first",
        status: 400,
      };
      return finishChoke(isForm, projectId, out);
    }
    if (!session) {
      const out: ChokeOutcome = {
        ok: false,
        code: "login",
        message: "sign in with x first",
        status: 401,
      };
      return finishChoke(isForm, projectId, out);
    }

    const out = await runChoke(
      projectId,
      proof,
      ip,
      clientId,
      msg,
      session.handle,
      session.sub,
      rating,
      show,
      session.avatar ?? ""
    );
    if (out.ok && proof) {
      after(async () => {
        try {
          const rid = await store.receiptSeqForProof(proof);
          if (rid) await pingIndexNow([receiptUrl("choke", rid)]);
        } catch (err) {
          console.error("[indexnow]", err);
        }
      });
    }
    return finishChoke(isForm, projectId, out);
  } catch (err) {
    console.error("[choke]", err);
    if (isForm && typeof projectId === "string" && projectId) {
      return Response.redirect(`https://${projectId}`, 302);
    }
    return Response.json({ error: "choke failed" }, { status: 500 });
  }
}

function finishChoke(isForm: boolean, projectId: string, out: ChokeOutcome): Response {
  if (!isForm) {
    if (!out.ok) {
      return Response.json({ error: out.message, retryAfter: out.retryAfter }, { status: out.status });
    }
    return Response.json(
      { ok: true, url: out.url, cooldown: COOLDOWN_SEC },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  // Form mode: ALWAYS land on the victim's exact URL — success or
  // cooldown/fail alike. The visitor asked to see the site; error
  // feedback lives in the main tab's feed, not in a bounce.
  if (!out.ok) {
    return Response.redirect(`https://${projectId || "outchoke.lol"}`, 302);
  }
  return Response.redirect(out.url!, 302);
}
