// Server-safe by design (NO "use client"): callable from both server and client components.
export type ReceiptKind = "vote" | "choke";

/** URL segment: internal 'vote' renders as pump forever. */
export function receiptHref(kind: ReceiptKind | string | undefined, rid?: number): string | null {
  if (!rid || (kind !== "vote" && kind !== "choke")) return null;
  return `/receipts/${kind === "vote" ? "pump" : "choke"}/${rid}`;
}
