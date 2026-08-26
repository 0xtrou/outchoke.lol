import type { MetadataRoute } from "next";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const revalidate = 300;

const base = SITE_URL;

const STATIC_PAGES: MetadataRoute.Sitemap = [
  { url: `${base}/ranks`, changeFrequency: "hourly", priority: 0.9 },
  { url: `${base}/u`, changeFrequency: "hourly", priority: 0.8 },
  { url: `${base}/stats`, changeFrequency: "hourly", priority: 0.7 },
  { url: `${base}/about`, changeFrequency: "monthly", priority: 0.6 },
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
    ];
  } catch {
    return pages;
  }
}
