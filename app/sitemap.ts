import type { MetadataRoute } from "next";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";

const base = SITE_URL;

const STATIC_PAGES: MetadataRoute.Sitemap = [
  { url: `${base}/ranks`, changeFrequency: "hourly", priority: 0.9 },
  { url: `${base}/day`, changeFrequency: "daily", priority: 0.8 },
  { url: `${base}/u`, changeFrequency: "hourly", priority: 0.8 },
  { url: `${base}/stats`, changeFrequency: "hourly", priority: 0.7 },
  { url: `${base}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
  { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  { url: `${base}/disclaimer`, changeFrequency: "yearly", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "hourly", priority: 1 },
    ...STATIC_PAGES,
  ];
  try {
    const projects = await store.listProjects();
    // dated recaps: every day from the first money receipt to today-1
    // (today's page keeps mutating; yesterday is recap-complete). Capped
    // at 180 entries so a long tail can't bloat the primary sitemap.
    const dayEntries: MetadataRoute.Sitemap = [];
    const first = await store.firstReceiptDay();
    if (first) {
      const todayUtc = new Date().toISOString().slice(0, 10);
      let cur = first;
      for (let i = 0; i < 180 && cur < todayUtc; i++) {
        dayEntries.push({
          url: `${base}/day/${cur}`,
          changeFrequency: "monthly",
          priority: 0.5,
        });
        const d = new Date(`${cur}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + 1);
        cur = d.toISOString().slice(0, 10);
      }
    }
    return [
      ...pages,
      ...projects.map((p) => ({
        url: `${base}/product/${p.id}/details`,
        changeFrequency: "hourly" as const,
        priority: 0.9,
        lastModified: new Date(p.lastDonor?.ts ?? p.createdAt),
      })),
      ...projects.map((p) => ({
        url: `${base}/p/${p.id}`,
        changeFrequency: "daily" as const,
        priority: 0.7,
        lastModified: new Date(p.lastDonor?.ts ?? p.createdAt),
      })),
      ...dayEntries,
    ];
  } catch {
    return pages;
  }
}
