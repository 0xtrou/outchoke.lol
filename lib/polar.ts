/**
 * Polar (polar.sh) integration — raw fetch against the REST API, no SDK.
 * Power top-ups are created server-side only and credited exclusively from
 * the signed webhook (`grant_pack_power`) — never from client calls.
 */

import crypto from "node:crypto";
import type { BandKey } from "./power";
import { BANDS } from "./power";

// Polar REST base. Production is the default; sandbox testing only overrides
// POLAR_API_BASE — tokens, products and webhook secrets are per-environment.
const API = (process.env.POLAR_API_BASE ?? "https://api.polar.sh/v1").replace(/\/+$/, "");

export const polarEnabled = Boolean(process.env.POLAR_ACCESS_TOKEN);

export const webhookSecretSet = Boolean(process.env.POLAR_WEBHOOK_SECRET);

/** band key -> polar price id, from POLAR_PRODUCTS JSON env. */
export const products: Partial<Record<BandKey, string>> = (() => {
  const raw = process.env.POLAR_PRODUCTS;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    const out: Partial<Record<BandKey, string>> = {};
    for (const b of BANDS) if (parsed[b.key]) out[b.key] = parsed[b.key];
    return out;
  } catch {
    return {};
  }
})();

export function bandForProduct(productId: string): BandKey | undefined {
  for (const [key, id] of Object.entries(products)) if (id === productId) return key as BandKey;
  return undefined;
}

export function originFrom(req: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (envUrl) return envUrl.replace(/\/+$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}

export interface TopupArgs {
  band: BandKey;
  sub: string;
  origin: string;
}

export async function createTopupCheckout(args: TopupArgs): Promise<{ url: string; id: string }> {
  const res = await fetch(`${API}/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      // Polar checkouts reference a product's PRICE object, not the product
      // itself — POLAR_PRODUCTS maps band key → price id.
      product_price_id: products[args.band],
      // {CHECKOUT_ID} (uppercase!) is substituted by Polar on redirect —
      // lowercase variants pass through literally.
      success_url: `${args.origin}/success?co={CHECKOUT_ID}`,
      metadata: {
        kind: "power",
        sub: args.sub,
        band: args.band,
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`polar checkout ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { id: string; url: string };
  if (!data?.url) throw new Error("polar checkout: no url");
  return { url: data.url, id: data.id };
}

/**
 * Resolve the POLAR CUSTOMER PORTAL destination for a paid checkout.
 *
 * Environment handling: production must run WITHOUT POLAR_API_BASE and with
 * the production token; legacy sandbox purchases live behind the sandbox
 * host. We probe the configured environment first, then the other well-known
 * host once, with whichever token is deployed. Returns null when nothing
 * resolves — callers fall back to our own printable document.
 */
export async function resolvePolarPortalUrl(
  checkoutId: string
): Promise<string | null> {
  if (!polarEnabled || !/^[A-Za-z0-9_-]{4,80}$/.test(checkoutId)) return null;

  const configuredBase = (process.env.POLAR_API_BASE ?? "").replace(/\/+$/, "");
  const hosts: string[] = [];
  if (configuredBase) {
    hosts.push(configuredBase);
    // sandbox-configured deployments may also hold live-org purchases
    hosts.push("https://api.polar.sh");
  } else {
    hosts.push("https://api.polar.sh");
    // prod-configured deployments may still serve pre-flip sandbox receipts
    hosts.push("https://sandbox-api.polar.sh");
  }

  const auth = { Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}` };

  for (const host of hosts) {
    try {
      const coRes = await fetch(`${host}/v1/checkouts/${encodeURIComponent(checkoutId)}`, {
        headers: auth,
        cache: "no-store",
      });
      if (!coRes.ok) continue;
      const co = (await coRes.json()) as {
        url?: string;
        order_id?: string;
        order?: { id?: string; url?: string; invoice_url?: string };
      };
      const orderId = co.order?.id ?? co.order_id;

      let url =
        typeof co.url === "string" && co.url.startsWith("https://") ? co.url : null;

      if (orderId) {
        const ordRes = await fetch(`${host}/v1/orders/${encodeURIComponent(orderId)}`, {
          headers: auth,
          cache: "no-store",
        });
        if (ordRes.ok) {
          const ord = (await ordRes.json()) as { url?: string; invoice_url?: string };
          const pick =
            (typeof ord.invoice_url === "string" && ord.invoice_url.startsWith("https://") && ord.invoice_url) ||
            (typeof ord.url === "string" && ord.url.startsWith("https://") && ord.url);
          // order/invoice views outlive checkout expiry — prefer them
          if (pick) url = pick;
        }
      }
      if (url) return url;
    } catch {
      /* next host */
    }
  }
  return null;
}

// ── webhook verification (Standard Webhooks, svix-style) ─────────────────

function candidateKeys(): Buffer[] {
  const secret = process.env.POLAR_WEBHOOK_SECRET ?? "";
  const keys: Buffer[] = [];
  if (secret) {
    keys.push(Buffer.from(secret, "utf8"));
    const stripped = secret.replace(/^whsec_/, "");
    if (stripped !== secret) {
      try {
        keys.push(Buffer.from(stripped, "base64"));
      } catch {
        /* not base64 — skip */
      }
    }
  }
  return keys;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/**
 * Verify Standard Webhooks signature: v1 scheme over
 * `${webhook-id}.${webhook-timestamp}.${rawBody}`, HMAC-SHA256, base64.
 * Rejects stale timestamps (replay protection, ±5 min).
 */
export function verifyWebhook(
  rawBody: string,
  headers: Headers
): { ok: true } | { ok: false; status: number; error: string } {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigHeader = headers.get("webhook-signature");
  if (!id || !ts || !sigHeader) return { ok: false, status: 401, error: "missing headers" };

  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(age) || age > 300) return { ok: false, status: 401, error: "stale timestamp" };

  const payload = `${id}.${ts}.${rawBody}`;
  const signatures = sigHeader
    .split(" ")
    .map((s) => s.trim())
    .filter((s) => s.startsWith("v1,"))
    .map((s) => s.slice(3));

  if (!signatures.length) return { ok: false, status: 401, error: "no v1 signature" };

  for (const key of candidateKeys()) {
    const expected = crypto.createHmac("sha256", key).update(payload).digest("base64");
    for (const provided of signatures) {
      if (timingSafeEqualStr(provided, expected)) return { ok: true };
    }
  }
  return { ok: false, status: 401, error: "bad signature" };
}
