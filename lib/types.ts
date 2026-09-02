import type { IconToken, ProjectIconKey } from "./icons";
import type { BandKey } from "./power";

/** Historical name kept ON PURPOSE across internal surfaces; semantically
 *  it is a POWER band ("spice"…"whale"), never a price tier. */
export type TierKey = BandKey;

export interface Project {
  id: string;
  name: string;
  domain: string; // e.g. "outbit.lol" (no scheme)
  tagline: string;
  icon: ProjectIconKey;
  createdAt: number;
  house?: boolean; // outchoke.lol itself
}

export interface Totals {
  usdCents: number;
  votes: number;
  clicks: number;
  refCents?: number; // legacy aggregate: usd this project routed via source domains (not user-facing)
  views?: number; // slide impressions + project-page loads
  linkClicks?: number; // outbound domain clicks
  pumpOpens?: number; // gift sheet opens
  searches?: number; // search-result clicks (intent signal, not engagement)
}

export interface RankedProject extends Project, Totals {
  rank: number; // 1-based, by usd desc then createdAt asc
  engagements?: number; // votes + taps + link clicks + pump opens (display)
  engagementScore?: number; // POWER + chokes*3 + views + links + pumps — rank tiebreak
  lastDonor?: { display: string; handle: string; amountCents: number; tier: string; ts: number; rid?: number } | null;
}

export type LiveEventType =
  | "vote"
  | "clicks"
  | "viewers"
  | "overtake"
  | "submit"
  | "metric"
  | "hello";

export interface LiveEvent {
  id: string;
  ts: number;
  type: LiveEventType;
  projectId?: string;
  tier?: TierKey;
  amountCents?: number;
  name?: string; // voter handle (sanitized)
  n?: number; // click burst size
  metricKind?: "view" | "link" | "pump" | "search";
  from?: number; // rank before
  to?: number; // rank after
  viewers?: number;
  forClient?: string; // set when a vote should be confirmed to its buyer
  donor?: string; // LEGACY masked-email label blob — never render raw; run through cleanLegacyDonor()
  uid?: string; // stable anon# tag — present ONLY on anonymous actions
  ref?: string; // checkout id that produced this event
  rid?: number; // public receipt id (= receipts.seq) when this event minted one
  receiptKind?: "vote" | "choke" | "submit"; // canonical ledger kind behind the event
  msg?: string; // lore-deck quote on the receipt (sanitized ≤160)
  twHandle?: string; // X handle on logged-in chokes — present ONLY when opted in
  twAvatar?: string; // X avatar URL, same opt-in gate as twHandle
  avatar?: string; // X avatar on opted-in pumps
}

export interface Snapshot {
  projects: RankedProject[];
  viewers: number;
  lastEventId: number; // feed cursor — events are consumed by numeric id
  ts: number;
}
