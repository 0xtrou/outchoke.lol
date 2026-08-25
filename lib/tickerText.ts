import { TIERS } from "./tiers";
import type { LiveEvent } from "./types";

/** Only votes and chokes become bottom-left ticker rows — the same rule
 *  the board worker applies to live events. */
export function isTickerEvent(e: LiveEvent): boolean {
  return e.type === "vote" || e.type === "clicks";
}

export interface TickerEntryLike {
  id: string;
  text: string;
  hot: boolean;
  projectId: string;
}

/** Single source of truth for ticker copy, shared by the worker (live)
 *  and the client replay (history). Null for non-ticker event types. */
export function tickerEntryFrom(
  e: LiveEvent,
  nameOf: (id: string) => string
): TickerEntryLike | null {
  if (e.type === "vote") {
    const tier = TIERS.find((t) => t.key === e.tier);
    const cents = e.amountCents ?? 0;
    return {
      id: e.id,
      text: `${tier?.emoji ?? "💸"} ${e.name ?? "anon"} dropped ${tier?.label ?? "VOTE"} $${(
        cents / 100
      ).toLocaleString("en-US")} on ${nameOf(e.projectId ?? "")}`,
      hot: cents >= 2500,
      projectId: e.projectId ?? "",
    };
  }
  if (e.type === "clicks") {
    const n = e.n ?? 1;
    return {
      id: e.id,
      text: `🫳 ${n} ${n === 1 ? "choke" : "chokes"} on ${nameOf(e.projectId ?? "")}`,
      hot: false,
      projectId: e.projectId ?? "",
    };
  }
  return null;
}
