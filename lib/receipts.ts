// Server-safe by design (NO "use client"): callable from both server and client components.
export type ReceiptKind = "vote" | "choke" | "submit";

/** URL is flat /receipts/:rid — kind arg kept for call-site ergonomics;
 *  the page resolves kind off the ledger itself. */
export function receiptHref(kind: ReceiptKind | string | undefined, rid?: number): string | null {
  void kind;
  if (!rid) return null;
  return `/receipts/${rid}`;
}
