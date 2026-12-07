import { rateLimit, clientIp, ipHash } from "@/lib/ratelimit";
import { validDomain } from "@/lib/validate";
import { store } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * First-party traffic beacon. Pageview-level only: path + referrer host +
 * UTM params captured on landing, deduped per session-bucket, hashed-IP
 * stamped. No cookies, no UA storage, no third parties — one receipt kind.
 * Always answers 204 (or 429 when throttled); never throws to the client.
 */

const UTM_RE = /^[A-Za-z0-9 _.-]{0,64}$/;

function cleanUtm(s: unknown): string {
  return typeof s === "string" && UTM_RE.test(s) ? s : "";
}

const SELF_REF =
  /^(www\.)?(opensource\.solo\.engineer|outchoke\.solo\.engineer|outchoke\.lol|outchoke\.vercel\.app|outchoke\.[a-z0-9-]+\.workers\.dev|localhost|127\.0\.0\.1)$/i;

export async function POST(req: Request) {
  try {
    let body: Record<string, unknown> | null = null;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {}
    if (!body || typeof body !== "object") return new Response(null, { status: 204 });

    const rawPath = typeof body.path === "string" ? body.path : "";
    if (
      !rawPath.startsWith("/") ||
      rawPath.length > 200 ||
      // eslint-disable-next-line no-control-regex
      /[\u0000-\u001f]/.test(rawPath)
    ) {
      return new Response(null, { status: 204 });
    }
    const path = rawPath;

    const ip = clientIp(req);
    if (!(await rateLimit("beacon", ip, 60, 60))) {
      return new Response(null, { status: 429 });
    }

    // project id out of the two detail-ish URL shapes; everything else is
    // site-level ('site' is the documented non-project bucket here). Detail
    // ids must be a REGISTERED root domain — ghosts never touch the ledger.
    const m = path.match(/^\/p\/([^/?#]+)$/) || path.match(/^\/product\/([^/]+)\/details$/);
    let project = "site";
    if (m && /^[A-Za-z0-9.-]{1,120}$/.test(m[1])) {
      try {
        const root = validDomain(m[1]);
        if (root && (await store.projectExists(root))) project = root;
      } catch {}
    }

    let refHost = "";
    if (typeof body.ref === "string" && body.ref.length < 2000) {
      try {
        refHost = new URL(body.ref).hostname.slice(0, 100).toLowerCase();
      } catch {}
      if (SELF_REF.test(refHost)) refHost = ""; // self-referrals aren't a source
    }

    const hash = ipHash(ip);
    const bucket = Math.floor(Date.now() / 1_800_000);
    const sid =
      typeof body.sid === "string" && /^[A-Za-z0-9-]{8,64}$/.test(body.sid)
        ? body.sid
        : hash;

    void store
      .recordVisit({
        project,
        path,
        refHost,
        utmSource: cleanUtm(body.us),
        utmMedium: cleanUtm(body.um),
        utmCampaign: cleanUtm(body.uc),
        utmTerm: cleanUtm(body.ut),
        dedupeKey: `${sid}:${path}:${bucket}`,
        ipHash: hash,
      })
      .catch(() => {});
  } catch {
    /* beacon must never surface an error */
  }
  return new Response(null, { status: 204 });
}
