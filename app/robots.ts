import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const BLOCKED = [
  "/api/",
  "/console",
  "/console/",
  "/projects",
  "/projects/",
  "/success",
  "/embed",
  "/r/",
  "/project/",
  "/u/",
];

const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot",
  "Amazonbot",
  "meta-externalagent",
  "CCBot",
  "Bytespider",
];

export default function robots(): MetadataRoute.Robots {
  const base = SITE_URL;
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: BLOCKED },
      ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/" })),
    ],
    sitemap: `${base}/sitemap-index.xml`,
  };
}
