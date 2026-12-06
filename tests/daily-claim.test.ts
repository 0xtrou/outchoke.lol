import { describe, expect, it } from "vitest";
import {
  DAILY_CLAIM_POWER,
  canClaimNow,
  claimDayKey,
  fmtUntilReset,
  nextClaimResetAt,
} from "@/lib/power";

// 00:00 Asia/Ho_Chi_Minh on 2026-12-07 == 17:00 UTC on 2026-12-06
const RESET = Date.UTC(2026, 11, 6, 17, 0, 0);

describe("daily claim day boundary (Asia/Ho_Chi_Minh, UTC+7)", () => {
  it("amount is a single constant", () => {
    expect(DAILY_CLAIM_POWER).toBe(100);
  });
  it("rolls the day at 17:00 UTC", () => {
    expect(claimDayKey(RESET - 1)).toBe("2026-12-06");
    expect(claimDayKey(RESET)).toBe("2026-12-07");
  });
  it("uses the local date, not the UTC date", () => {
    // 23:30 UTC Dec 31 is already 06:30 Jan 1 in Ho Chi Minh City
    expect(claimDayKey(Date.UTC(2026, 11, 31, 23, 30))).toBe("2027-01-01");
    // 05:00 UTC is 12:00 local, same date
    expect(claimDayKey(Date.UTC(2026, 11, 6, 5, 0))).toBe("2026-12-06");
  });
  it("next reset is the following local midnight", () => {
    expect(nextClaimResetAt(RESET - 1)).toBe(RESET);
    expect(nextClaimResetAt(RESET)).toBe(RESET + 86_400_000);
    expect(nextClaimResetAt(Date.UTC(2026, 11, 6, 0, 0))).toBe(RESET);
    expect(new Date(nextClaimResetAt(Date.UTC(2026, 11, 6, 9, 15))).toISOString()).toBe("2026-12-06T17:00:00.000Z");
  });
  it("matches Intl's view of the zone", () => {
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 3_600_000 * 7 + 60_000) {
      expect(claimDayKey(t)).toBe(fmt.format(t));
    }
  });
  it("claimed state expires at the reset, no carry-over", () => {
    const next = nextClaimResetAt(RESET - 3_600_000);
    expect(canClaimNow(false, next, RESET - 3_600_000)).toBe(true);
    expect(canClaimNow(true, next, RESET - 1)).toBe(false);
    expect(canClaimNow(true, next, RESET)).toBe(true);
  });
  it("formats time until reset", () => {
    expect(fmtUntilReset(RESET - (5 * 60 + 12) * 60_000)).toBe("5h 12m");
    expect(fmtUntilReset(RESET - 12 * 60_000)).toBe("12m");
    expect(fmtUntilReset(RESET - 30_000)).toBe("<1m");
  });
});
