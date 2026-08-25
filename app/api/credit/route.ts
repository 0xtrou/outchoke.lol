import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Post-payment truth: what did this checkout credit? Read-only, keyed by
 *  the polar checkout id that Polar itself appended to the success URL. */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("creditlookup", ip, 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const co = new URL(req.url).searchParams.get("co") ?? "";
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(co)) {
    return Response.json({ error: "bad checkout id" }, { status: 400 });
  }
  try {
    const credit = await store.lookupCredit(co);
    return Response.json(
      { credit },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[credit]", err);
    return Response.json({ credit: null });
  }
}
