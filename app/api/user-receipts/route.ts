import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { ANON_ALIAS_RE, HANDLE_KEY_RE } from "@/lib/anon";

export const dynamic = "force-dynamic";

/** Pumper-page receipt history slice — vote receipts for one donor key,
 *  newest first. Rows are whitelist-only (no checkout ids, proofs, emails). */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!(await rateLimit("uhistory", ip, 60, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const url = new URL(req.url);
  const key = url.searchParams.get("key") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  // three namespaces: legacy hex dkey · anon#tag · opted-in @handle
  if (!/^[a-f0-9]{8,64}$/i.test(key) && !ANON_ALIAS_RE.test(key) && !HANDLE_KEY_RE.test(key)) {
    return Response.json({ error: "bad key" }, { status: 400 });
  }
  try {
    const data = await store.donorReceipts(key, page, 20);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[user-receipts]", err);
    return Response.json({ total: 0, pages: 1, page: 1, rows: [] });
  }
}
