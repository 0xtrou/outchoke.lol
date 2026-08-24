import type { MetadataRoute } from "next";
import { store } from "@/lib/store";
import { SEED } from "@/lib/seed";
import type { Project } from "@/lib/types";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ?? "https://outdoor.lol";
  let projects: Project[] = SEED.map((s) => s.project);
  try {
    await store.ensureInit();
    projects = await store.listProjects();
  } catch {
    /* demo fallback keeps the sitemap alive */
  }
  return [
    { url: base, changeFrequency: "hourly", priority: 1 },
    { url: `${base}/ranks`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/stats`, changeFrequency: "hourly", priority: 0.7 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/disclaimer`, changeFrequency: "yearly", priority: 0.3 },
    ...projects.map((p) => ({
      url: `${base}/product/${p.id}/details`,
      changeFrequency: "hourly" as const,
      priority: 0.8,
    })),
  ];
}
