import { toPower } from "@/lib/power";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const FEED_LIMIT = 200;
const BASE = SITE_URL;

type ReceiptRow = Awaited<ReturnType<typeof store.receiptsPublicPage>>[number];

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function who(r: ReceiptRow): string {
  return r.who || "anon";
}

function buildItem(r: ReceiptRow): string {
  const path = `/receipts/${r.kind === "vote" ? "pump" : r.kind}/${r.seq}`;
  const link = `${BASE}${path}`;
  const power = toPower(r.amount_cents).toLocaleString("en-US");
  const title =
    r.kind === "vote"
      ? `${who(r)} pumped ${power} PWR into ${r.project_id} · receipt #${r.seq}`
      : r.kind === "submit"
        ? `${who(r)} listed ${r.project_id} · receipt #${r.seq}`
        : `${who(r)} choked ${r.project_id} · receipt #${r.seq}`;
  const body = r.msg
    ? `“${r.msg}”`
    : r.kind === "submit"
      ? "fresh meat on the board."
      : "proof of work, straight off the ledger.";
  return (
    `<item>` +
    `<title>${esc(title)}</title>` +
    `<link>${esc(link)}</link>` +
    `<guid isPermaLink="true">${esc(link)}</guid>` +
    `<pubDate>${new Date(r.ts).toUTCString()}</pubDate>` +
    `<description>${esc(body)}</description>` +
    `</item>`
  );
}

export async function GET() {
  let items: ReceiptRow[] = [];
  try {
    items = (await store.receiptsPublicPage(0, FEED_LIMIT)) ?? [];
  } catch (err) {
    console.error("[feed]", err);
  }

  const newest = items[0]?.ts ?? Date.now();
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">` +
    `<channel>` +
    `<title>outchoke.lol — the live ledger</title>` +
    `<link>${esc(BASE)}</link>` +
    `<atom:link href="${esc(`${BASE}/feed.xml`)}" rel="self" type="application/rss+xml" />` +
    `<description>every pump and every choke, straight off the leaderboard ledger. pump. choke. cope.</description>` +
    `<language>en</language>` +
    `<lastBuildDate>${new Date(newest).toUTCString()}</lastBuildDate>` +
    `<ttl>5</ttl>` +
    items.map(buildItem).join("") +
    `</channel>` +
    `</rss>`;

  return new Response(body, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
