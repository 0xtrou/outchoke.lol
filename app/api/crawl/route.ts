import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";
import { validDomain } from "@/lib/validate";

export const dynamic = "force-dynamic";

const FETCH_TIMEOUT_MS = 5000;
const MAX_BYTES = 512 * 1024;

function decodeEntities(input: string): string {
  // Sources sometimes double-encode (&amp;#x27;) — decode until stable, max 3.
  let s = input;
  for (let i = 0; i < 3; i++) {
    const next = s
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&apos;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/&#x27;/gi, "'")
      .replace(/&#x26;/gi, "&");
    if (next === s) break;
    s = next;
  }
  // eslint-disable-next-line no-control-regex
  return s
    .replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function firstMatch(html: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const v = decodeEntities(m[1]);
      if (v) return v;
    }
  }
  return null;
}

/**
 * Crawler for the submit form: fetch https://{domain} and extract the
 * title / meta description / og:site_name so the user can confirm instead of
 * typing. Hardened: root-domain validation only (blocks SSRF vectors),
 * HTTPS only, 5s timeout, 512KB cap, HTML content-type only.
 */
export async function POST(req: Request) {
  let body: { domain?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const domain = validDomain(body.domain);
  if (!domain) {
    return Response.json({ error: "must be a real root domain (e.g. yourapp.com)" }, { status: 400 });
  }

  // Per-logic throttles — validation first so garbage burns no budget:
  // - per (ip, domain): politeness toward the target site
  // - per ip: generous anti-scanner ceiling across all domains
  const ip = clientIp(req);
  if (!(await rateLimit("crawld", ipHash(`${ip}:${domain}`), 3, 60))) {
    return Response.json(
      { error: `${domain} needs a breather — try that one again in a minute` },
      { status: 429 }
    );
  }
  if (!(await rateLimit("crawl", ip, 40, 60))) {
    return Response.json({ error: "too much crawling. wait a bit." }, { status: 429 });
  }

  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(`https://${domain}`, {
      signal: ac.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "outchoke.lol-crawler/1.0 (+https://opensource.solo.engineer/outchoke)",
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) {
      return Response.json({ error: `site responded ${res.status}` }, { status: 502 });
    }
    const ctype = res.headers.get("content-type") ?? "";
    if (!ctype.includes("text/html") && !ctype.includes("xhtml")) {
      return Response.json({ error: "not an html page" }, { status: 415 });
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    const html = new TextDecoder("utf-8", { fatal: false })
      .decode(buf.subarray(0, Math.min(buf.length, MAX_BYTES)))
      .toLowerCase();

    const title = firstMatch(html, [/<title[^>]*>([^<]{1,300})<\/title>/i]);
    const siteName = firstMatch(html, [
      /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']{1,200})["']/i,
      /<meta[^>]+content=["']([^"']{1,200})["'][^>]+property=["']og:site_name["']/i,
    ]);
    const description = firstMatch(html, [
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,400})["']/i,
      /<meta[^>]+content=["']([^"']{1,400})["'][^>]+name=["']description["']/i,
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{1,400})["']/i,
    ]);

    let rawName = siteName ?? title ?? domain.split(".")[0];
    rawName = decodeEntities(rawName);
    // site_name is often just the domain — reduce to the bare word.
    if (rawName.toLowerCase() === domain) {
      rawName = domain.split(".")[0];
    }
    const name = rawName.slice(0, 24);
    const tagline = description ? decodeEntities(description).slice(0, 90) : "";

    return Response.json({ ok: true, name, tagline, title: title ?? null, siteName: siteName ?? null });
  } catch (err) {
    const msg = (err as Error).name === "AbortError" ? "site timed out" : "couldn't reach the site";
    console.warn("[crawl]", domain, (err as Error).message?.slice(0, 120));
    return Response.json({ error: `${msg} — fill it in manually` }, { status: 502 });
  }
}
