// Server-safe by design (NO "use client"): callable from both server and client components.
export type ReceiptKind = "vote" | "choke" | "submit";

/** URL segment: internal 'vote' renders as pump forever; a listing is a
 *  receipt too and keeps its own /receipts/submit/:rid surface. */
export function receiptHref(kind: ReceiptKind | string | undefined, rid?: number): string | null {
  if (!rid) return null;
  if (kind === "vote") return `/receipts/pump/${rid}`;
  if (kind === "choke" || kind === "submit") return `/receipts/${kind}/${rid}`;
  return null;
}
