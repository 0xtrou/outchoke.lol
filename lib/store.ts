/**
 * Store: thin typed facade over Supabase Postgres.
 * Postgres owns atomicity, idempotency (unique partial indexes) and rank
 * math; this module only shapes data for the app. No demo mode, no second
 * backend, no in-memory fallback — Supabase is the single reality.
 */

import { rpc, rest, supabaseEnabled } from "./supabase";
import { MAX_PROJECTS } from "./seed";
import { projectIconKey, type ProjectIconKey } from "./icons";
import { ipHash } from "./ratelimit";
import type { LiveEvent, RankedProject } from "./types";

export { supabaseEnabled };

interface BoardRow {
  id: string;
  name: string;
  domain: string;
  tagline: string;
  emoji: string;
  house: boolean;
  created_epoch: number;
  usd_cents: number | null;
  votes: number | null;
  chokes: number | null;
  views: number | null;
  link_clicks: number | null;
  pump_opens: number | null;
  searches: number | null;
  ref_cents: number | null;
  engagement_score: number | null;
  rank: number;
  ld_who: string | null;
  ld_amount_cents: number | null;
  ld_tier: string | null;
  ld_ts: number | null;
  ld_rid: number | null;
}

function toRanked(r: BoardRow): RankedProject {
  const usdCents = Number(r.usd_cents ?? 0);
  const votes = Number(r.votes ?? 0);
  const chokes = Number(r.chokes ?? 0);
  const linkClicks = Number(r.link_clicks ?? 0);
  const pumpOpens = Number(r.pump_opens ?? 0);
  return {
    id: r.id,
    name: r.name,
    domain: r.domain,
    tagline: r.tagline,
    icon: projectIconKey(r.emoji),
    house: r.house || undefined,
    createdAt: Number(r.created_epoch),
    usdCents,
    votes,
    clicks: chokes,
    views: Number(r.views ?? 0),
    linkClicks,
    pumpOpens,
    searches: Number(r.searches ?? 0),
    refCents: Number(r.ref_cents ?? 0),
    rank: Number(r.rank),
    engagements: votes + chokes + linkClicks + pumpOpens,
    engagementScore: Number(r.engagement_score ?? 0),
    lastDonor: r.ld_who
      ? {
          // ready-to-render anon#-aware label straight off board_v3's
          // identity cascade — never a masked-email blob anymore
          display: r.ld_who,
          handle: "",
          amountCents: Number(r.ld_amount_cents ?? 0),
          tier: r.ld_tier ?? "",
          ts: Number(r.ld_ts ?? 0),
          rid: r.ld_rid != null ? Number(r.ld_rid) : undefined,
        }
      : null,
  };
}

export interface SpendPowerArgs {
  projectId: string;
  sub: string;
  /** idempotency nonce minted client-side pre-flight */
  nonce: string;
  /** power in DISPLAY units (integer PWR) — spend_power applies the ×10
   *  stored conversion itself; never pre-multiply here */
  power: number;
  band: string;
  name?: string;
  avatar?: string;
  anonUid?: string;
  clientId?: string;
  refDomain?: string;
  msg?: string;
  rating?: number;
}

export interface SpendResult {
  ok: boolean;
  code?: "bad" | "size" | "dup" | "broke";
  balance?: number;
  rid?: number;
  from?: number;
  to?: number;
}

export interface LedgerRow {
  rid: number;
  kind: string;
  projectId: string;
  ts: number;
  /** power in STORED scale (legacy cents) */
  powerStored: number;
  flow: "in" | "out";
  label: string;
  msg: string;
  who: string;
}

export interface SubmitInput {
  id: string;
  name: string;
  tagline?: string;
  icon?: ProjectIconKey;
}

export const store = {
  /** Legacy seam — every runtime table is provisioned by migrations now. */
  async ensureInit(): Promise<void> {},

  async listProjects(): Promise<RankedProject[]> {
    const rows = await rpc<BoardRow[]>("board_v3", { p_limit: MAX_PROJECTS });
    return rows.map(toRanked);
  },

  async projectExists(id: string): Promise<boolean> {
    const rows = await rest<{ id: string }[]>("projects", {
      id: `eq.${id}`,
      select: "id",
      limit: "1",
    });
    return rows.length > 0;
  },

  async spendPower(args: SpendPowerArgs): Promise<SpendResult> {
    return rpc<SpendResult>("spend_power", {
      p_project: args.projectId,
      p_sub: args.sub,
      p_nonce: args.nonce,
      p_power: args.power,
      p_label: args.band,
      p_name: args.name ?? "",
      p_avatar: args.avatar ?? "",
      p_anon_uid: args.anonUid ?? "",
      p_client_id: args.clientId ?? "",
      p_ref: args.refDomain ?? "",
      p_msg: args.msg ?? "",
      p_rating: args.rating ?? 0,
    });
  },

  /** Balance in STORED scale + whether the signup grant receipt
   *  already exists for this sub (claimed=true = grant minted). */
  async powerWallet(sub: string): Promise<{ power: number; claimed: boolean }> {
    const v = await rpc<{ power: number; claimed: boolean }>("power_wallet", { p_sub: sub });
    return { power: Number(v?.power ?? 0), claimed: Boolean(v?.claimed) };
  },

  /** One-time welcome claim. Server dedupes forever via uniq_grant_id. */
  async claimSignupPower(sub: string): Promise<{ ok: boolean; code?: string; rid?: number }> {
    return rpc("grant_signup_power", { p_sub: sub });
  },

  /** Roster: last-seen X profile (login leg). Fire-and-forget callers. */
  async upsertUserProfile(sub: string, handle: string, name: string | null): Promise<void> {
    await rpc("upsert_user_profile", { p_sub: sub, p_handle: handle, p_name: name });
  },

  /** Consented marketing email (user-initiated surfaces only, e.g. X OAuth email). */
  async upsertUserEmail(sub: string, email: string): Promise<void> {
    await rpc("set_user_marketing_email", { p_sub: sub, p_email: email });
  },

  /** Billing/receipt emails from MoonPay checkouts — deduped array (users.moonpay_emails), NOT promo consent. */
  async upsertUserBillingEmail(sub: string, email: string): Promise<void> {
    await rpc("upsert_user_billing_email", { p_sub: sub, p_email: email });
  },

  /** MoonPay webhook side of a top-up — idempotent on charge id. */
  async grantPackPower(
    checkoutId: string,
    sub: string,
    powerStored: number,
    paidCents: number
  ): Promise<{ ok: boolean; duplicate?: boolean; rid?: number }> {
    return rpc("grant_pack_power", {
      p_checkout_id: checkoutId,
      p_sub: sub,
      p_power: powerStored,
      p_paid_cents: paidCents,
    });
  },

  /** Post-topup confirmation lookup for the success page poll. */
  async packLookup(
    checkoutId: string
  ): Promise<{ rid: number; sub: string; power: number; paidCents: number; ts: number } | null> {
    const res = await rpc<{
      rid: number;
      sub: string;
      power: number;
      paid_cents: number;
      ts: string;
    }[]>("pack_lookup", { p_checkout_id: checkoutId });
    const v = Array.isArray(res) ? res[0] : (res as unknown as never);
    if (!v) return null;
    return {
      rid: Number(v.rid),
      sub: v.sub,
      power: Number(v.power),
      paidCents: Number(v.paid_cents),
      ts: new Date(v.ts).getTime(),
    };
  },

  async packLookupSub(
    sub: string
  ): Promise<{ rid: number; sub: string; power: number; paidCents: number; ts: number } | null> {
    const res = await rpc<{
      rid: number;
      sub: string;
      power: number;
      paid_cents: number;
      ts: string;
    }[]>("pack_lookup_sub", { p_sub: sub });
    const v = Array.isArray(res) ? res[0] : (res as unknown as never);
    if (!v) return null;
    return {
      rid: Number(v.rid),
      sub: v.sub,
      power: Number(v.power),
      paidCents: Number(v.paid_cents),
      ts: new Date(v.ts).getTime(),
    };
  },

  /** Own-wallet history — credits (packs/grants) and spends, newest first. */
  async powerLedger(
    sub: string,
    page = 1,
    per = 20,
    flow: "all" | "in" | "out" = "all",
    q = ""
  ): Promise<{ total: number; rows: LedgerRow[] }> {
    const [rows, total] = await Promise.all([
      rpc<
        {
          rid: number;
          kind: string;
          project_id: string;
          ts: string;
          power: number;
          flow: "in" | "out";
          label: string;
          msg: string;
          who: string;
        }[]
      >("power_ledger", { p_sub: sub, p_page: page, p_per: per, p_flow: flow, p_q: q }),
      rpc<number>("power_ledger_count", { p_sub: sub, p_flow: flow, p_q: q }).catch(() => 0),
    ]);
    return {
      total: Number(total ?? 0),
      rows: (rows ?? []).map((r) => ({
        rid: Number(r.rid),
        kind: r.kind,
        projectId: r.project_id ?? "",
        ts: new Date(r.ts).getTime(),
        powerStored: Number(r.power),
        flow: r.flow,
        label: r.label ?? "",
        msg: r.msg ?? "",
        who: r.who ?? "",
      })),
    };
  },

  /** Views/links/pumps. Returns receipt seq, or null when the dedupe key
   *  already consumed this event (view windows). */
  async recordMetric(
    projectId: string,
    kind: "view" | "link" | "pump" | "search",
    n = 1,
    ipHash = "",
    dedupeKey = ""
  ): Promise<boolean> {
    if (n < 1) return false;
    const seq = await rpc<number | null>("record_interaction", {
      p_kind: kind,
      p_project: projectId,
      p_ip_hash: ipHash,
      p_n: n,
      p_dedupe_key: dedupeKey,
    });
    return seq !== null;
  },

  async readEvents(since: number): Promise<LiveEvent[]> {
    const rows = await rpc<
      { id: number; type: string; project_id: string | null; payload: Record<string, unknown> }[]
    >("read_events", { p_since: since, p_limit: 80 });
    return rows.map((row) => ({
      ...(row.payload as Partial<LiveEvent>),
      id: String(row.id),
      type: row.type as LiveEvent["type"],
      projectId: row.project_id ?? undefined,
      ts: Number((row.payload as { ts?: number }).ts ?? Date.now()),
    })) as LiveEvent[];
  },

  async touchViewers(clientId: string): Promise<number> {
    return rpc<number>("touch_viewer", { p_client_id: clientId });
  },

  async latestEventId(): Promise<number> {
    return rpc<number>("latest_event_id");
  },

  /** First-party attribution beacon — one quiet ledger row per session-bucket. */
  async recordVisit(v: {
    project?: string;
    path: string;
    refHost?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmTerm?: string;
    dedupeKey?: string;
    ipHash?: string;
  }): Promise<boolean> {
    return rpc<boolean>("record_visit", {
      p_project: v.project ?? "site",
      p_path: v.path,
      p_rh: v.refHost ?? "",
      p_us: v.utmSource ?? "",
      p_um: v.utmMedium ?? "",
      p_uc: v.utmCampaign ?? "",
      p_ut: v.utmTerm ?? "",
      p_dk: v.dedupeKey ?? "",
      p_ip_hash: v.ipHash ?? "",
    }).catch(() => false);
  },

  /** Traffic-source rollup for /stats — utm:<source> / ref:<host> / direct. */
  async visitSources(days = 7): Promise<{ src: string; n: number }[]> {
    try {
      const rows = await rpc<{ src: string; n: number }[]>("visit_sources", { p_days: days });
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  },

  /** Mean user rating (1..5) + rated-receipt count for a project. */
  async projectRating(id: string): Promise<{ n: number; avg: number }> {
    try {
      const v = await rpc<{ n: number; avg: number } | null>("project_ratings", { p_project: id });
      return v ? { n: Number(v.n ?? 0), avg: Number(v.avg ?? 0) } : { n: 0, avg: 0 };
    } catch {
      return { n: 0, avg: 0 };
    }
  },

  /** One UTC day of money receipts — whitelist-only, show-gated, msg-bearing. */
  async dayDigest(date: string): Promise<{
    totals: { usd: number; pumps: number; chokes: number };
    projects: { id: string; n: number; cents: number }[];
    rows: {
      rid: number;
      kind: "vote" | "choke";
      projectId: string;
      ts: number;
      who: string;
      tier: string;
      cents: number;
      msg: string;
    }[];
  } | null> {
    try {
      const v = await rpc<Awaited<ReturnType<typeof store.dayDigest>>>(
        "day_digest",
        { p_day: date }
      );
      if (!v || typeof v !== "object") return null;
      return {
        totals: v.totals ?? { usd: 0, pumps: 0, chokes: 0 },
        projects: Array.isArray(v.projects) ? v.projects : [],
        rows: Array.isArray(v.rows) ? v.rows : [],
      };
    } catch {
      return null;
    }
  },

  async projectDayDigest(
    project: string,
    days = 7
  ): Promise<{
    days: {
      day: string;
      amount: number;
      pumps: number;
      chokes: number;
      topMsg?: string;
      topWho?: string | null;
      topRid?: number;
    }[];
  }> {
    try {
      const v = await rpc<{
        days: {
          day: string;
          amount: number;
          pumps: number;
          chokes: number;
          topMsg?: string;
          topWho?: string | null;
          topRid?: number;
        }[];
      }>("project_day_digest", { p_project: project, p_days: days });
      if (v && Array.isArray(v.days)) return v;
    } catch {
      /* fail-open */
    }
    return { days: [] };
  },

  /** Earliest UTC date with money receipts — bounds the /day archive range. */
  async firstReceiptDay(): Promise<string | null> {
    try {
      const d = await rpc<string | null>("first_receipt_day");
      return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    } catch {
      return null;
    }
  },

  async receiptPublic(kind: "pump" | "choke", rid: number) {
    return rpc<{
      rid: number;
      kind: "vote" | "choke" | "submit";
      projectId: string;
      ts: number;
      tier: string;
      amountCents: number;
      who: string; // ready-to-render label — show-gated, never an email mask
      dkey: string;
      uid: string; // anon# tag, present only on anonymous rows
      twHandle: string;
      avatar: string;
      twAvatar: string;
      msg: string;
      rating: number;
    } | null>("receipt_public", { p_kind: kind, p_rid: rid });
  },

  // Flat receipt URLs carry no kind — resolve it off the ledger first (same
  // allowlist receipt_public enforces; sitemaps publish this mapping already),
  // then reuse the whitelisted projection so nothing private leaks.
  async receiptPublicById(rid: number) {
    const rows = await rest<Array<{ kind: string }>>("receipts", {
      seq: `eq.${rid}`,
      kind: "in.(vote,choke,submit)",
      select: "kind",
    });
    const kind = rows[0]?.kind;
    if (!kind) return null;
    return this.receiptPublic(kind === "vote" ? "pump" : (kind as "choke"), rid);
  },

  async newChallenge(): Promise<{
    challengeId: string;
    question: string;
    options: number[];
  }> {
    return rpc("choke_new_challenge");
  },

  /** SEO/RSS projection row — mirrors the receipt_public whitelist contract. */
  async receiptsPublicCount(): Promise<number> {
    return rpc<number>("receipts_public_count");
  },

  async receiptSeqForProof(proof: string): Promise<number | null> {
    const seq = await rpc<number | null>("receipt_seq_for_proof", { p_proof: proof });
    return seq == null ? null : Number(seq);
  },

  async receiptsPublicPage(
    offsetRows = 0,
    limit = 10000
  ): Promise<
    {
      seq: number;
      kind: "vote" | "choke" | "submit";
      project_id: string;
      ts: number;
      tier: string;
      amount_cents: number;
      msg: string;
      who: string;
    }[]
  > {
    return rpc("receipts_public_page", {
      p_offset: offsetRows,
      p_limit: limit,
    });
  },

  async verifyChallenge(
    challengeId: string,
    answer: number
  ): Promise<string> {
    return rpc<string>("choke_verify_answer", {
      p_challenge: challengeId,
      p_answer: answer,
    });
  },

  async consumeChoke(
    proof: string,
    projectId: string,
    ip: string,
    cooldownSec: number,
    clientId = "",
    opts: { msg?: string; twHandle?: string; twId?: string; rating?: number; twAvatar?: string; showIdentity?: boolean; uid?: string } = {}
  ): Promise<{ ok: boolean; code?: string; url?: string; retryAfter?: number }> {
    return rpc("choke_consume", {
      p_proof: proof,
      p_project: projectId,
      p_ip_hash: ipHash(ip),
      p_cooldown_sec: cooldownSec,
      p_client_id: clientId,
      p_msg: opts.msg ?? "",
      p_tw_handle: opts.twHandle ?? "",
      p_tw_id: opts.twId ?? "",
      p_rating: opts.rating ?? 0,
      p_tw_avatar: opts.twAvatar ?? "",
      p_show_identity: opts.showIdentity ?? false,
      p_uid: opts.uid ?? "",
    });
  },

  async donorBoard(limit = 100) {
    return rpc<
      { rank: number; donor_key: string; who: string; total_cents: number; votes: number; last_tier: string; last_ts: number }[]
    >("donor_board", { p_limit: limit });
  },

  async donorPage(key: string) {
    return rpc<{
      donor: {
        donorKey: string; who: string;
        totalCents: number; votes: number; lastTier: string; lastTs: number;
      } | null;
      donations: { rid?: number; projectId: string; amountCents: number; tier: string; ts: number }[];
    }>("donor_page", { p_key: key });
  },

  /** Session-owned listings for the /projects console page — projects joined
   *  to their submit receipt (twId = X sub), live stats folded in. */
  async myProjects(sub: string, page = 1, per = 10) {
    return rpc<{
      total: number;
      pages: number;
      page: number;
      rows: {
        rid: number; ts: number;
        id: string; name: string; domain: string;
        tagline: string; icon: string;
        usdCents: number; votes: number; chokes: number; views: number;
      }[];
    }>("my_projects", { p_sub: sub, p_page: page, p_per: per });
  },

  async projectDonors(project: string, page = 1, per = 10) {
    return rpc<{
      total: number;
      pages: number;
      page: number;
      rows: {
        rank: number; dkey: string; who: string;
        totalCents: number; votes: number; tier: string; donations: number; lastTs: number;
      }[];
    }>("project_donors", { p_project: project, p_page: page, p_per: per });
  },

  async projectHistory(project: string, page = 1, per = 10) {
    return rpc<{
      total: number;
      pages: number;
      page: number;
      rows: {
        rid?: number;
        kind: "vote" | "choke" | "submit"; ts: number; who: string;
        dkey: string; uid?: string; tier: string; amountCents: number;
        msg?: string; rating?: number;
      }[];
    }>("project_history", { p_project: project, p_page: page, p_per: per });
  },

  /** Pumper-page receipt history — one dkey's vote receipts, newest first. */
  async donorReceipts(key: string, page = 1, per = 20) {
    return rpc<{
      total: number;
      pages: number;
      page: number;
      rows: {
        rid?: number;
        kind: "vote";
        projectId: string;
        ts: number;
        tier: string;
        amountCents: number;
        msg?: string;
        rating?: number;
      }[];
    }>("donor_receipts", { p_key: key, p_page: page, p_per: per });
  },

  /** Session-owned account history — every pump/choke/listing receipt this
   *  identity minted (anon rows included), newest first. */
  async accountReceipts(sub: string, page = 1, per = 20, q = "") {
    return rpc<{
      total: number;
      pages: number;
      page: number;
      rows: {
        rid?: number;
        kind: "vote" | "choke" | "submit";
        projectId: string;
        ts: number;
        uid?: string;
        tier: string;
        amountCents: number;
        msg?: string;
        rating?: number;
      }[];
    }>("account_receipts", { p_sub: sub, p_page: page, p_per: per, p_q: q });
  },

  /** Session-owned single ledger row (per-receipt PDF source of truth). */
  async powerLedgerRow(
    sub: string,
    rid: number
  ): Promise<
    | (LedgerRow & {
        paidCentsStored: number;
        checkoutId: string;
        senderPK: string;
        txSig: string;
        fromToken: string;
        fromAmount: string;
        toToken: string;
        toAmount: string;
      })
    | null
  > {
    const res = await rpc<
      {
        rid: number; kind: string; project_id: string | null; ts: string;
        power: number; flow: "in" | "out"; label: string; msg: string; who: string;
        paid_cents: number; checkout_id: string;
        sender_pk: string; tx_sig: string;
        from_token: string; from_amount: string;
        to_token: string; to_amount: string;
      }[]
    >("power_ledger_row", { p_sub: sub, p_rid: rid });
    const v = Array.isArray(res) ? res[0] : (res as unknown as never);
    if (!v) return null;
    return {
      rid: Number(v.rid),
      kind: v.kind,
      projectId: v.project_id ?? "",
      ts: new Date(v.ts).getTime(),
      powerStored: Number(v.power),
      flow: v.flow,
      label: v.label ?? "",
      msg: v.msg ?? "",
      who: v.who ?? "",
      paidCentsStored: Number(v.paid_cents ?? 0),
      checkoutId: v.checkout_id ?? "",
      senderPK: v.sender_pk ?? "",
      txSig: v.tx_sig ?? "",
      fromToken: v.from_token ?? "",
      fromAmount: v.from_amount ?? "",
      toToken: v.to_token ?? "",
      toAmount: v.to_amount ?? "",
    };
  },

  async submitProject(
    input: SubmitInput & { uid?: string; sub?: string }
  ): Promise<{ ok: boolean; error?: string; rid?: number }> {
    return rpc<{ ok: boolean; error?: string; rid?: number }>("submit_project", {
      p_id: input.id,
      p_name: input.name,
      p_domain: input.id,
      p_tagline: input.tagline ?? "",
      p_emoji: input.icon || "package",
      p_max: MAX_PROJECTS,
      p_uid: input.uid ?? "",
      p_sub: input.sub ?? "",
    });
  },

  /** Persist hel.io charge → pageUrl mapping for moonpay-link redirect. */
  async storeChargeUrl(chargeId: string, pageUrl: string): Promise<void> {
    await rpc('store_charge_url', { p_charge_id: chargeId, p_page_url: pageUrl });
  },

  /** Resolve the hel.io pageUrl for a charge ID. */
  async resolveChargeUrl(chargeId: string): Promise<string | null> {
    return rpc<string | null>('resolve_charge_url', { p_charge_id: chargeId });
  },

  /** Verify a charge was created by our checkout API. */
  async verifyChargeExists(chargeId: string): Promise<string | null> {
    return rpc<string | null>('verify_charge_exists', { p_charge_id: chargeId });
  },

  /** Enrich a pack receipt with on-chain wallet/tx details. */
  async enrichPackReceipt(
    rid: number, senderPK: string, txSig: string,
    fromToken: string, fromAmount: string, toToken: string, toAmount: string
  ): Promise<void> {
    await rpc('enrich_pack_receipt', {
      p_rid: rid, p_sender_pk: senderPK, p_tx_sig: txSig,
      p_from_token: fromToken, p_from_amount: fromAmount,
      p_to_token: toToken, p_to_amount: toAmount,
    });
  },
};
