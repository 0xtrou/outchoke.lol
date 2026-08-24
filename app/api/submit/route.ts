import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { validDomain, validEmoji, sanitizeName, sanitizeTagline } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Submit a new .lol project to the board. Auto-live (it's a meme, not an
 * enterprise) but guarded: strict domain validation, field caps, global
 * project cap, and a hard IP rate limit.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("submit", ip, 3, 3600))) {
    return Response.json({ error: "3 subs/hour max. touch grass." }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }

  const domain = validDomain(body.domain);
  if (!domain) {
    return Response.json(
      { error: "must be a real root domain (e.g. yourapp.com — no subdomains, no www)" },
      { status: 400 }
    );
  }
  const name = sanitizeName(body.name).toUpperCase().slice(0, 16) || domain.split(".")[0].toUpperCase();
  const tagline = sanitizeTagline(body.tagline);
  const emoji = validEmoji(body.emoji);

  try {
    await store.ensureInit();
    const result = await store.submitProject({ name, domain, tagline, emoji });
    if (!result.ok) return Response.json({ error: result.error }, { status: 409 });
    return Response.json({ ok: true, project: result.project });
  } catch (err) {
    console.error("[submit]", err);
    return Response.json({ error: "submit failed" }, { status: 500 });
  }
}
