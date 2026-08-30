/**
 * MoonPay Commerce (hel.io) integration — raw fetch against the REST API, no
 * SDK. Power top-ups are created server-side only and credited exclusively
 * from the signed webhook (`grant_pack_power`) — never from client calls.
 *
 * Sandbox/prod switch is pure env: point MOONPAY_API_BASE at
 * https://api.dev.hel.io with dev keys (app.dev.hel.io) for sandbox, leave it
 * unset for production (api.hel.io, app.hel.io). Tokens, paylinks and webhook
 * shared tokens are per-environment.
 */

import crypto from "node:crypto";
import type { BandKey } from "./power";
import { BANDS } from "./power";

const API = (process.env.MOONPAY_API_BASE ?? "https://api.hel.io").replace(/\/+$/, "");

export const moonpayEnabled = Boolean(process.env.MOONPAY_API_KEY && process.env.MOONPAY_API_SECRET);

export const webhookTokenSet = Boolean(process.env.MOONPAY_WEBHOOK_TOKEN);

/** band key -> MoonPay Commerce paylink id, from MOONPAY_PAYLINKS JSON env. */
export const paylinks: Partial<Record<BandKey, string>> = (() => {
  const raw = process.env.MOONPAY_PAYLINKS;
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

export function bandForPaylink(paylinkId: string): BandKey | undefined {
  for (const [key, id] of Object.entries(paylinks)) if (id === paylinkId) return key as BandKey;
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

/**
 * Build the MoonPay hosted transaction-receipt URL for a given charge ID.
 * Derives the correct domain from MOONPAY_API_BASE so it works in both
 * sandbox (moonpay.dev.hel.io) and production (moonpay.hel.io) without
 * any extra env vars.
 */
export function moonpayTransactionUrl(chargeId: string): string {
  const isDev = /\.dev\./.test(process.env.MOONPAY_API_BASE ?? "");
  const domain = isDev ? "moonpay.dev.hel.io" : "moonpay.hel.io";
  return `https://${domain}/transactions/outgoing/${encodeURIComponent(chargeId)}`;
}

export interface TopupArgs {
  band: BandKey;
  sub: string;
  origin: string;
}

/**
 * Create a single-use charge from a paylink. Auth is dual: the PUBLIC api key
 * rides the query string, the SECRET api key is the bearer token (both from
 * the dashboard's Developer → API page). Our wallet key rides inside
 * `additionalJSON` — server-stamped here, the only thing the webhook trusts.
 */
export async function createTopupCheckout(args: TopupArgs): Promise<{ url: string; id: string }> {
  const key = process.env.MOONPAY_API_KEY ?? "";
  const res = await fetch(`${API}/v1/charge/api-key?apiKey=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.MOONPAY_API_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      paymentRequestId: paylinks[args.band],
      successRedirectUrl: `${args.origin}/success`,
      prepareRequestBody: {
        customerDetails: {
          additionalJSON: JSON.stringify({ kind: "power", sub: args.sub, band: args.band }),
        },
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`moonpay charge ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { id?: string; pageUrl?: string };
  if (!data?.pageUrl) throw new Error("moonpay charge: no pageUrl");
  return { url: data.pageUrl, id: data.id ?? "" };
}

// ── webhook verification (dual-layer: bearer token + body HMAC) ────────────

function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

/**
 * MoonPay Commerce sends every webhook with an `Authorization: Bearer
 * <sharedToken>` header AND an `X-Signature` holding the HMAC-SHA256 hex
 * digest of the raw body keyed with the same shared token. Both layers must
 * pass; signature compare is timing-safe against the RAW body.
 */
export function verifyWebhook(
  rawBody: string,
  headers: Headers
): { ok: true; token: string } | { ok: false; status: number; error: string } {
  const token = process.env.MOONPAY_WEBHOOK_TOKEN ?? "";
  if (!token) return { ok: false, status: 500, error: "not configured" };

  const auth = headers.get("authorization") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!bearer || !timingSafeEqualStr(bearer, token)) {
    return { ok: false, status: 401, error: "bad token" };
  }

  const sig = (headers.get("x-signature") ?? "").trim();
  if (!sig) return { ok: false, status: 401, error: "missing signature" };
  const expected = crypto.createHmac("sha256", token).update(rawBody).digest("hex");
  if (!timingSafeEqualStr(sig, expected)) return { ok: false, status: 401, error: "bad signature" };

  return { ok: true, token };
}

/** Depth-first collect of every value stored under `key` in a JSON blob. */
export function collectDeep(root: unknown, key: string): unknown[] {
  const out: unknown[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (k === key) out.push(v);
        walk(v);
      }
    }
  };
  walk(root);
  return out;
}

