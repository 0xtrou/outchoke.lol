import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshD1 } from "./helpers/d1";
import { store } from "@/lib/store";
import { authStore } from "@/lib/db/auth";
import { rateLimit } from "@/lib/ratelimit";
import { checkOtp, hashOtp, OTP_MAX_ATTEMPTS } from "@/lib/otp";
import { DAILY_CLAIM_POWER, claimDayKey, toStored } from "@/lib/power";
import { walletFor } from "@/lib/wallet";
import type { D1Database } from "@/lib/db/d1";

// Real SQL against a local D1 (migrations/*.sql applied by wrangler).
let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await freshD1());
}, 60_000);
afterAll(async () => {
  await dispose?.();
});

let n = 0;
const nonce = () => `nonce_${Date.now()}_${++n}`;
const SECRET = "test-secret";

async function listProject(id: string, sub = "u_lister000000000000000000") {
  return store.submitProject({ id, name: id.split(".")[0].toUpperCase(), tagline: `${id} tagline`, icon: "package", uid: "anon#abc123", sub });
}

describe("boot data", () => {
  it("ships the lore deck the pump/choke flows require", async () => {
    const r = await db.prepare(`SELECT kind, COUNT(*) AS n FROM prompt_messages GROUP BY kind ORDER BY kind`).all<{ kind: string; n: number }>();
    expect(r.results).toEqual([
      { kind: "choke", n: 1000 },
      { kind: "pump", n: 1000 },
    ]);
  });
});

describe("daily claim", () => {
  it("grants once per account per Asia/Ho_Chi_Minh day, even under concurrent claims", async () => {
    const sub = "u_claimer0000000000000000";
    const day = claimDayKey(Date.UTC(2026, 11, 6, 12));
    const results = await Promise.all(
      Array.from({ length: 8 }, () => authStore.claimDaily(sub, day, DAILY_CLAIM_POWER))
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => r.dup)).toHaveLength(7);
    expect(await authStore.claimedOn(sub, day)).toBe(true);
    expect(await store.powerBalance(sub)).toBe(toStored(DAILY_CLAIM_POWER));

    // the next VN day (00:00 UTC+7 = 17:00 UTC) is a new claim
    const next = claimDayKey(Date.UTC(2026, 11, 6, 17));
    expect(next).not.toBe(day);
    expect(await authStore.claimedOn(sub, next)).toBe(false);
    expect((await authStore.claimDaily(sub, next, DAILY_CLAIM_POWER)).ok).toBe(true);
    expect(await store.powerBalance(sub)).toBe(toStored(2 * DAILY_CLAIM_POWER));

    // another account on the same day is independent
    expect((await authStore.claimDaily("u_other00000000000000000", day, DAILY_CLAIM_POWER)).ok).toBe(true);
  });

  it("wallet view reports claimed-today", async () => {
    const sub = "u_walletview0000000000000";
    const now = Date.UTC(2026, 11, 6, 12);
    expect((await walletFor(sub, now)).claimed).toBe(false);
    await authStore.claimDaily(sub, claimDayKey(now), DAILY_CLAIM_POWER);
    const w = await walletFor(sub, now);
    expect(w).toMatchObject({ power: DAILY_CLAIM_POWER, claimed: true });
  });
});

describe("spend POWER", () => {
  it("never goes negative under concurrent spends", async () => {
    await listProject("spendtarget.com");
    const sub = "u_spender0000000000000000";
    await authStore.claimDaily(sub, "2026-12-06", DAILY_CLAIM_POWER); // 100 POWER
    // 12 parallel 25-POWER pumps against a 100-POWER wallet → exactly 4 land
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        store.spendPower({ projectId: "spendtarget.com", sub, nonce: nonce(), power: 25, band: "spice", anonUid: "anon#def456", msg: "hi", rating: 5 })
      )
    );
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    const broke = results.filter((r) => !r.ok);
    expect(broke.every((r) => r.code === "broke")).toBe(true);
    expect(await store.powerBalance(sub)).toBe(0);
    const total = await db
      .prepare(`SELECT SUM(amount) AS s FROM receipts WHERE sub = ? AND kind = 'vote'`)
      .bind(sub)
      .first<{ s: number }>();
    expect(total?.s).toBe(toStored(100));
  });

  it("is idempotent per nonce and validates amounts", async () => {
    const sub = "u_nonce00000000000000000";
    await authStore.claimDaily(sub, "2026-12-06", DAILY_CLAIM_POWER);
    const nc = nonce();
    const args = { projectId: "spendtarget.com", sub, nonce: nc, power: 10, band: "spice", anonUid: "anon#aaa111" };
    const first = await store.spendPower(args);
    expect(first).toMatchObject({ ok: true, balance: toStored(90) });
    expect(first.rid).toBeGreaterThan(0);
    expect(await store.spendPower(args)).toEqual({ ok: false, code: "dup" });
    expect(await store.powerBalance(sub)).toBe(toStored(90));
    expect((await store.spendPower({ ...args, nonce: nonce(), power: 7 })).code).toBe("size");
    expect((await store.spendPower({ ...args, nonce: nonce(), projectId: "nope.com" })).code).toBe("bad");
    // broke reports the current balance
    expect(await store.spendPower({ ...args, nonce: nonce(), power: 1000 })).toEqual({ ok: false, code: "broke", balance: toStored(90) });
    // ledger: one grant in, one spend out
    const ledger = await store.powerLedger(sub);
    expect(ledger.total).toBe(2);
    expect(ledger.rows.map((r) => r.flow)).toEqual(["out", "in"]);
    expect((await store.powerLedger(sub, 1, 20, "in")).total).toBe(1);
    expect(await store.powerLedgerRow(sub, first.rid!)).toMatchObject({ flow: "out", powerStored: toStored(10) });
    expect(await store.powerLedgerRow("u_someoneelse000000000000", first.rid!)).toBeNull();
  });
});

describe("OTP persistence", () => {
  const email = "pumper@example.com";
  it("counts attempts, expires, and consumes once", async () => {
    const now = Date.now();
    await authStore.issueOtp(email, hashOtp(email, "123456", SECRET), now + 600_000, "iphash");
    const a1 = await authStore.attemptOtp(email);
    expect(a1).toMatchObject({ attempts: 1, consumedAt: null });
    expect(checkOtp(a1!, email, "000000", now, SECRET)).toBe("mismatch");
    // concurrent attempts each count — no lost updates
    const many = await Promise.all(Array.from({ length: 4 }, () => authStore.attemptOtp(email)));
    expect(many.map((r) => r!.attempts).sort()).toEqual([2, 3, 4, 5]);
    const a6 = await authStore.attemptOtp(email);
    expect(a6!.attempts).toBe(OTP_MAX_ATTEMPTS + 1);
    expect(checkOtp(a6!, email, "123456", now, SECRET)).toBe("locked");

    // a fresh code supersedes the old one
    await authStore.issueOtp(email, hashOtp(email, "654321", SECRET), now + 600_000, "iphash");
    const b = await authStore.attemptOtp(email);
    expect(b!.attempts).toBe(1);
    expect(b!.id).not.toBe(a1!.id);
    expect(checkOtp(b!, email, "654321", now, SECRET)).toBe("ok");
    expect(checkOtp(b!, email, "654321", now + 600_000, SECRET)).toBe("expired");
    // single use, even when two verifies race
    const consumed = await Promise.all([authStore.consumeOtp(b!.id), authStore.consumeOtp(b!.id)]);
    expect(consumed.filter(Boolean)).toHaveLength(1);
    expect(await authStore.attemptOtp(email)).toBeNull();
  });

  it("finds or creates one account per email", async () => {
    const [a, b] = await Promise.all([authStore.accountForEmail("new@example.com"), authStore.accountForEmail("new@example.com")]);
    expect(a.sub).toBe(b.sub);
    expect(a.sub).toMatch(/^u_[0-9a-f]{24}$/);
    expect(a.handle).toMatch(/^pumper_[0-9a-f]{6}$/);
    expect((await authStore.accountForEmail("new@example.com")).sub).toBe(a.sub);
  });
});

describe("submit project", () => {
  it("lists once, mints a listing receipt + live event", async () => {
    const since = await store.latestEventId();
    const res = await listProject("newlisting.io", "u_owner00000000000000000");
    expect(res.ok).toBe(true);
    expect(res.rid).toBeGreaterThan(0);
    expect(await listProject("newlisting.io")).toEqual({ ok: false, error: "already on the board" });
    const events = await store.readEvents(since);
    expect(events.find((e) => e.type === "submit")).toMatchObject({ projectId: "newlisting.io", rid: res.rid, uid: "anon#abc123" });
    expect(await store.receiptPublicById(res.rid!)).toMatchObject({ kind: "submit", projectId: "newlisting.io", who: "anon#abc123", msg: "newlisting.io tagline" });
    const mine = await store.myProjects("u_owner00000000000000000");
    expect(mine.total).toBe(1);
    expect(mine.rows[0]).toMatchObject({ id: "newlisting.io", rid: res.rid });
    const hist = await store.projectHistory("newlisting.io");
    expect(hist.rows[0]).toMatchObject({ kind: "submit" });
  });
});

describe("board", () => {
  it("returns ranked rows with projections folded by the triggers", async () => {
    await listProject("alpha.dev");
    await listProject("beta.dev");
    const sub = "u_boarder0000000000000000";
    await authStore.claimDaily(sub, "2026-12-06", DAILY_CLAIM_POWER);
    await store.spendPower({ projectId: "alpha.dev", sub, nonce: nonce(), power: 20, band: "spice", name: "@pumper_aaaaaa", msg: "go alpha", rating: 4 });
    const since = await store.latestEventId();
    const big = await store.spendPower({ projectId: "beta.dev", sub, nonce: nonce(), power: 50, band: "fire", anonUid: "anon#bbb222", msg: "go beta", rating: 5 });
    expect(big.ok).toBe(true);
    expect(big.to).toBeLessThan(big.from!);

    const board = await store.listProjects();
    expect(board.map((p) => p.rank)).toEqual(board.map((_, i) => i + 1));
    const beta = board.find((p) => p.id === "beta.dev")!;
    const alpha = board.find((p) => p.id === "alpha.dev")!;
    expect(beta.rank).toBeLessThan(alpha.rank);
    expect(beta.usdCents).toBe(toStored(50));
    expect(beta.votes).toBe(1);
    expect(beta.lastDonor).toMatchObject({ display: "anon#bbb222", amountCents: toStored(50), rid: big.rid });
    expect(alpha.lastDonor?.display).toBe("@pumper_aaaaaa");

    const events = await store.readEvents(since);
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(["vote", "overtake"]));
    expect(events.find((e) => e.type === "vote")).toMatchObject({ rid: big.rid, receiptKind: "vote", uid: "anon#bbb222", msg: "go beta" });

    // pumper ranks + per-project pumpers + charts come from the same folds
    const donors = await store.donorBoard();
    expect(donors.find((d) => d.donor_key === "@pumper_aaaaaa")).toMatchObject({ who: "@pumper_aaaaaa", total_cents: toStored(20) });
    expect((await store.donorPage("anon#bbb222")).donations).toHaveLength(1);
    expect((await store.projectDonors("beta.dev")).rows[0]).toMatchObject({ dkey: "anon#bbb222", totalCents: toStored(50) });
    expect((await store.donorReceipts("@pumper_aaaaaa")).total).toBe(1);
    const buckets = await db.prepare(`SELECT s, n FROM chart_buckets WHERE project_id = 'beta.dev' AND series = 'usd' AND tf = 60`).all<{ s: number; n: number }>();
    expect(buckets.results).toEqual([{ s: 50, n: 1 }]);
    expect(await store.projectRating("beta.dev")).toEqual({ n: 1, avg: 5 });
    expect((await store.accountReceipts(sub, 1, 20, "beta")).total).toBe(1);
    const today = new Date().toISOString().slice(0, 10);
    const digest = await store.dayDigest(today);
    expect(digest?.totals.pumps).toBeGreaterThanOrEqual(2);
    expect(await store.firstReceiptDay()).toBe(today);
  });

  it("metrics dedupe per window and feed the board", async () => {
    expect(await store.recordMetric("alpha.dev", "view", 1, "h", "vw:h:alpha.dev:1")).toBe(true);
    expect(await store.recordMetric("alpha.dev", "view", 1, "h", "vw:h:alpha.dev:1")).toBe(false);
    expect(await store.recordMetric("alpha.dev", "link", 1, "h")).toBe(true);
    expect(await store.recordMetric("alpha.dev", "link", 1, "h")).toBe(true);
    const alpha = (await store.listProjects()).find((p) => p.id === "alpha.dev")!;
    expect(alpha.views).toBe(1);
    expect(alpha.linkClicks).toBe(2);
  });
});

describe("choke", () => {
  it("captcha → single-use proof → receipt, with a per-IP cooldown", async () => {
    const ch = await store.newChallenge();
    expect(ch.options).toHaveLength(4);
    const row = await db.prepare(`SELECT answer FROM choke_challenges WHERE id = ?`).bind(ch.challengeId).first<{ answer: number }>();
    expect(ch.options).toContain(row!.answer);
    // wrong answer burns the challenge
    const wrong = await store.newChallenge();
    const wrongRow = await db.prepare(`SELECT answer FROM choke_challenges WHERE id = ?`).bind(wrong.challengeId).first<{ answer: number }>();
    expect(await store.verifyChallenge(wrong.challengeId, wrongRow!.answer + 1)).toBe("");
    expect(await store.verifyChallenge(wrong.challengeId, wrongRow!.answer)).toBe("");

    const proof = await store.verifyChallenge(ch.challengeId, row!.answer);
    expect(proof).not.toBe("");
    expect(await store.verifyChallenge(ch.challengeId, row!.answer)).toBe(""); // no replay

    const since = await store.latestEventId();
    const out = await store.consumeChoke(proof, "alpha.dev", "1.2.3.4", 30, "c1", { msg: "cope", twHandle: "pumper_x", twId: "u_choker00000000000000000", rating: 2, showIdentity: true });
    expect(out).toMatchObject({ ok: true, url: "https://alpha.dev" });
    expect(await store.consumeChoke(proof, "alpha.dev", "9.9.9.9", 30)).toEqual({ ok: false, code: "hands" });
    expect(await store.receiptSeqForProof(proof)).toBe(out.rid);
    const ev = (await store.readEvents(since)).find((e) => e.type === "clicks");
    expect(ev).toMatchObject({ projectId: "alpha.dev", twHandle: "pumper_x", rid: out.rid });

    // same IP inside the cooldown → tired
    const ch2 = await store.newChallenge();
    const r2 = await db.prepare(`SELECT answer FROM choke_challenges WHERE id = ?`).bind(ch2.challengeId).first<{ answer: number }>();
    const proof2 = await store.verifyChallenge(ch2.challengeId, r2!.answer);
    const tired = await store.consumeChoke(proof2, "alpha.dev", "1.2.3.4", 30);
    expect(tired.code).toBe("tired");
    expect(tired.retryAfter).toBeGreaterThan(0);
    expect((await store.listProjects()).find((p) => p.id === "alpha.dev")!.clicks).toBe(1);
  });
});

describe("rate limit", () => {
  it("allows max per window, then blocks; scopes are independent", async () => {
    const res = await Promise.all(Array.from({ length: 5 }, () => rateLimit("t-scope", "10.0.0.1", 3, 60)));
    expect(res.filter(Boolean)).toHaveLength(3);
    expect(await rateLimit("t-scope", "10.0.0.2", 3, 60)).toBe(true);
    expect(await rateLimit("t-other", "10.0.0.1", 3, 60)).toBe(true);
  });
});

describe("events + presence", () => {
  it("reads by cursor and counts viewers", async () => {
    const all = await store.readEvents(0);
    expect(all.length).toBeGreaterThan(0);
    const ids = all.map((e) => Number(e.id));
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    const last = ids[ids.length - 1];
    expect(await store.latestEventId()).toBe(last);
    expect(await store.readEvents(last)).toEqual([]);
    expect(await store.touchViewers("client-a")).toBe(1);
    expect(await store.touchViewers("client-b")).toBe(2);
  });
});
