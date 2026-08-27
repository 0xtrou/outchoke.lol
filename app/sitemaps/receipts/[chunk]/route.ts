import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10000;

type ReceiptRow = Awaited<ReturnType<typeof store.receiptsPublicPage>>[number];

function locFor(r: ReceiptRow, base: string): string {
  // internal 'vote' renders as pump forever; listings own /receipts/submit/
  const kind = r.kind === "vote" ? "pump" : r.kind;
  return `${base}/receipts/${kind}/${r.seq}`;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ chunk: string }> }
) {
  const { chunk } = await ctx.params;
  const m = /^(\d{1,4})\.xml$/.exec(chunk);
  if (!m) return new Response("not found", { status: 404 });

  const base = SITE_URL;
  let urls: string[] = [];
  let lastmod = "";
  try {
    const rows = await store.receiptsPublicPage(Number(m[1]) * PAGE_SIZE, PAGE_SIZE);
    urls = rows.map((r) => locFor(r, base));
    if (rows.length > 0) lastmod = new Date(rows[0].ts).toISOString();
  } catch (err) {
    console.error("[receipt-sitemap]", err);
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    urls
      .map(
        (u) =>
          `<url><loc>${esc(u)}</loc>${
            lastmod ? `<lastmod>${lastmod}</lastmod>` : ""
          }</url>`
      )
      .join("") +
    `</urlset>`;
  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}
