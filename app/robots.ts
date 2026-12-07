import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { BASE_PATH } from "@/lib/base-path";

// Paths are host-absolute: the app is served under BASE_PATH.
const BLOCKED = [
  "/api/",
  "/console",
  "/console/",
  "/projects",
  "/projects/",
  "/login",
  "/embed",
  "/r/",
  "/project/",
  "/u/",
].map((p) => `${BASE_PATH}${p}`);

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
      { userAgent: "*", allow: `${BASE_PATH}/`, disallow: BLOCKED },
      ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: `${BASE_PATH}/` })),
    ],
    sitemap: `${base}/sitemap-index.xml`,
  };
}
