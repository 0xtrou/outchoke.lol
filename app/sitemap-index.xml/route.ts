import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const PAGE_SIZE = 10000;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET() {
  const base = SITE_URL;
  const entries = [{ loc: `${base}/sitemap.xml` }];
  try {
    const count = await store.receiptsPublicCount();
    for (let i = 0; i < Math.ceil(count / PAGE_SIZE); i++) {
      entries.push({ loc: `${base}/sitemaps/receipts/${i}.xml` });
    }
  } catch (err) {
    console.error("[sitemap-index]", err);
  }
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    entries
      .map((e) => `<sitemap><loc>${esc(e.loc)}</loc></sitemap>`)
      .join("") +
    `</sitemapindex>`;
  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}
