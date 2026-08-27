import { createHash } from "node:crypto";
import { SITE_URL } from "./site";

export const INDEXNOW_KEY = createHash("sha256")
  .update(`${process.env.INDEXNOW_KEY || ""}|${SITE_URL}|outchoke`)
  .digest("hex")
  .slice(0, 32);

export function receiptUrl(kind: "vote" | "choke" | "submit", rid: number): string {
  if (kind === "vote") return `${SITE_URL}/receipts/pump/${rid}`;
  return `${SITE_URL}/receipts/${kind}/${rid}`;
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
