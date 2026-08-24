import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { createCheckout, originFrom, polarEnabled, products } from "@/lib/polar";
import { sanitizeName, sanitizeClientId, validDomain } from "@/lib/validate";
import { tierByKey } from "@/lib/tiers";
import type { TierKey } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Create a Polar checkout for a vote. Amounts live in Polar products —
 * the client only ever sends { projectId, tier }, never a price.
 * Without Polar env vars this runs a simulated checkout (demo mode).
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("checkout", ip, 10, 60))) {
    return Response.json({ error: "too hot. wait a minute." }, { status: 429 });
  }
  let body: { projectId?: string; tier?: string; name?: string; clientId?: string; ref?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad body" }, { status: 400 });
  }
  const tier = tierByKey(String(body.tier ?? ""));
  if (!tier) return Response.json({ error: "bad tier" }, { status: 400 });
  if (!body.projectId || typeof body.projectId !== "string") {
    return Response.json({ error: "bad project" }, { status: 400 });
  }
  // Affiliate ref must look like a board domain; validated against the board
  // again at credit time.
  const ref = validDomain(body.ref) ?? "";

  try {
    await store.ensureInit();
    if (!(await store.projectExists(body.projectId))) {
      return Response.json({ error: "unknown project" }, { status: 404 });
    }
    const name = sanitizeName(body.name);
    const clientId = sanitizeClientId(body.clientId);
    const origin = originFrom(req);

    if (!polarEnabled) {
      // Demo mode: simulate the paid webhook after a short delay.
      const demoId = `demo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      setTimeout(() => {
        store
          .creditVote({
            projectId: body.projectId!,
            amountCents: tier.amount * 100,
            tier: tier.key,
            name,
            forClient: clientId,
            ref: ref || undefined,
            idempotencyKey: demoId,
            demo: true,
          })
          .catch((e) => console.error("[demo-credit]", e));
      }, 2200);
      return Response.json({ url: `${origin}/success?co=${demoId}`, demo: true });
    }

    if (!products[tier.key as TierKey]) {
      return Response.json(
        { error: `tier "${tier.key}" has no polar product configured` },
        { status: 500 }
      );
    }
    const co = await createCheckout({
      tier: tier.key,
      projectId: body.projectId,
      name,
      clientId,
      ref: ref || undefined,
      origin,
    });
    return Response.json({ url: co.url });
  } catch (err) {
    console.error("[checkout]", err);
    return Response.json({ error: "checkout failed. try again." }, { status: 500 });
  }
}
