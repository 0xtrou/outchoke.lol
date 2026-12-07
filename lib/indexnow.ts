import { createHash } from "node:crypto";
import { SITE_URL } from "./site";

export const INDEXNOW_KEY = createHash("sha256")
  .update(`${process.env.INDEXNOW_KEY || ""}|${SITE_URL}|outchoke`)
  .digest("hex")
  .slice(0, 32);

export function receiptUrl(kind: "vote" | "choke" | "submit", rid: number): string {
  void kind;
  return `${SITE_URL}/receipts/${rid}`;
}

export async function pingIndexNow(urls: string[]): Promise<void> {
  if (urls.length === 0) return;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE_URL).host,
        key: INDEXNOW_KEY,
        // The key file lives under the base path (/outchoke/<key>.txt), not
        // at the host root, so engines must be told where to find it.
        keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
        urlList: urls.slice(0, 100),
      }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok && res.status !== 202 && res.status !== 200) {
      console.warn("[indexnow] submit rejected:", res.status);
    }
  } catch (err) {
    console.error("[indexnow]", err);
  }
}
