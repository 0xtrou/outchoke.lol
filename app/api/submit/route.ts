import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { validDomain, validProjectIcon, sanitizeName, sanitizeTagline } from "@/lib/validate";
import { sessionFromCookieHeader } from "@/lib/session";
import { anonAlias } from "@/lib/donor";
import { pingIndexNow, receiptUrl } from "@/lib/indexnow";
import { after } from "next/server";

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
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json(
      { error: "sign in to submit", code: "login" },
      { status: 401 }
    );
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
  // Reachability gate — a leaderboard of dead links is a dead leaderboard.
  // ANY http response (even 403 bot-walls) proves the site exists; only
  // DNS failures, refused connections and timeouts are rejected.
  {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 4000);
    try {
      await fetch(`https://${domain}`, {
        signal: ac.signal,
        redirect: "follow",
        headers: { "User-Agent": "outchoke.lol-crawler/1.0 (+https://opensource.solo.engineer/outchoke)" },
        cache: "no-store",
      });
    } catch {
      return Response.json(
        { error: `${domain} isn't reachable over https — bring it online first` },
        { status: 400 }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  const name = sanitizeName(body.name).toUpperCase().slice(0, 16) || domain.split(".")[0].toUpperCase();
  const tagline = sanitizeTagline(body.tagline);
  const icon = validProjectIcon(body.icon);

  try {
    // Listing receipts ride the same anon display rule as every action:
    // pseudonymous uid only; the account sub stays internal for moderation.
    const result = await store.submitProject({
      id: domain,
      name,
      tagline,
      icon,
      uid: anonAlias(session.sub),
      sub: session.sub,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: 409 });
    if (result.rid) {
      after(async () => {
        try {
          await pingIndexNow([receiptUrl("submit", result.rid!)]);
        } catch (err) {
          console.error("[indexnow]", err);
        }
      });
    }
    return Response.json({ ok: true, rid: result.rid ?? null });
  } catch (err) {
    console.error("[submit]", err);
    return Response.json({ error: "submit failed" }, { status: 500 });
  }
}
