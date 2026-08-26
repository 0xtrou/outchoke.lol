import { TIERS } from "./tiers";
import type { IconToken } from "./icons";
import type { LiveEvent } from "./types";

/** Votes/chokes always; link+pump+search metrics add energy. Plain views stay
 *  counter-only (volume too high for the feed). */
export function isTickerEvent(e: LiveEvent): boolean {
  if (e.type === "vote" || e.type === "clicks") return true;
  if (e.type === "metric") return e.metricKind === "link" || e.metricKind === "pump" || e.metricKind === "search";
  return false;
}

export interface TickerEntryLike {
  id: string;
  text: string;
  hot: boolean;
  projectId: string;
  rid?: number;
  receiptKind?: "vote" | "choke";
  ts?: number;
  icon?: IconToken; // metric glyphs
  avatar?: string; // only present when the user opted into a public identity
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
      text: `${e.donor ?? e.name ?? "anon"} dropped ${tier?.label ?? "PUMP"} $${(
        cents / 100
      ).toLocaleString("en-US")} on ${nameOf(e.projectId ?? "")}`,
      hot: cents >= 2500,
      projectId: e.projectId ?? "",
      rid: e.rid,
      receiptKind: e.receiptKind,
      ts: e.ts,
      avatar: e.avatar,
    };
  }
  if (e.type === "metric" && e.metricKind === "search") {
    return {
      id: e.id,
      text: `someone searched their way to ${nameOf(e.projectId ?? "")}`,
      hot: false,
      projectId: e.projectId ?? "",
      icon: "spark",
    };
  }
  if (e.type === "metric" && (e.metricKind === "link" || e.metricKind === "pump")) {
    const verb = e.metricKind === "link" ? "clicked through to" : "is lining up a pump on";
    return {
      id: e.id,
      text: `someone ${verb} ${nameOf(e.projectId ?? "")}`,
      hot: false,
      projectId: e.projectId ?? "",
      icon: "spark",
    };
  }
  if (e.type === "clicks") {
    const n = e.n ?? 1;
    const name = nameOf(e.projectId ?? "");
    return {
      id: e.id,
      text: e.twHandle
        ? `@${e.twHandle} choked ${name}`
        : `${n} ${n === 1 ? "choke" : "chokes"} on ${name}`,
      hot: false,
      projectId: e.projectId ?? "",
      rid: e.rid,
      receiptKind: e.receiptKind,
      ts: e.ts,
      avatar: e.twAvatar,
      icon: "choke",
    };
  }
  return null;
}
