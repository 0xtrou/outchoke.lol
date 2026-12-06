import { describe, expect, it } from "vitest";
import {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_SEC,
  checkOtp,
  generateOtp,
  hashOtp,
  normalizeCode,
  normalizeEmail,
  safeEqualHex,
  secureRandomInt,
  type OtpRecord,
} from "@/lib/otp";

const SECRET = "test-secret";
const EMAIL = "pumper@example.com";
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

function rec(code: string, over: Partial<OtpRecord> = {}): OtpRecord {
  return {
    codeHash: hashOtp(EMAIL, code, SECRET),
    expiresAt: NOW + OTP_TTL_SEC * 1000,
    attempts: 1,
    consumedAt: null,
    ...over,
  };
}

describe("generation", () => {
  it("always yields 6 digits, zero-padded", () => {
    expect(generateOtp(() => 7)).toBe("000007");
    expect(generateOtp(() => 999999)).toBe("999999");
    for (let i = 0; i < 200; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });
  it("secureRandomInt stays in range", () => {
    for (let i = 0; i < 1000; i++) {
      const n = secureRandomInt(10);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(10);
    }
  });
});

describe("hashing", () => {
  it("is keyed by secret and bound to the email", () => {
    const h = hashOtp(EMAIL, "123456", SECRET);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("123456");
    expect(hashOtp(EMAIL, "123456", "other")).not.toBe(h);
    expect(hashOtp("other@example.com", "123456", SECRET)).not.toBe(h);
  });
  it("safeEqualHex handles mismatched lengths", () => {
    expect(safeEqualHex("abcd", "abcd")).toBe(true);
    expect(safeEqualHex("abcd", "abce")).toBe(false);
    expect(safeEqualHex("abcd", "abc")).toBe(false);
  });
});

describe("verification", () => {
  it("accepts the right code", () => {
    expect(checkOtp(rec("123456"), EMAIL, "123456", NOW, SECRET)).toBe("ok");
  });
  it("rejects a wrong code", () => {
    expect(checkOtp(rec("123456"), EMAIL, "654321", NOW, SECRET)).toBe("mismatch");
  });
  it("rejects the right code for another email", () => {
    expect(checkOtp(rec("123456"), "x@example.com", "123456", NOW, SECRET)).toBe("mismatch");
  });
  it("expires at exactly 10 minutes", () => {
    const r = rec("123456");
    expect(checkOtp(r, EMAIL, "123456", r.expiresAt - 1, SECRET)).toBe("ok");
    expect(checkOtp(r, EMAIL, "123456", r.expiresAt, SECRET)).toBe("expired");
  });
  it("allows 5 attempts, locks the 6th even with the right code", () => {
    expect(checkOtp(rec("123456", { attempts: OTP_MAX_ATTEMPTS }), EMAIL, "123456", NOW, SECRET)).toBe("ok");
    expect(checkOtp(rec("123456", { attempts: OTP_MAX_ATTEMPTS + 1 }), EMAIL, "123456", NOW, SECRET)).toBe("locked");
  });
  it("is single use", () => {
    expect(checkOtp(rec("123456", { consumedAt: NOW - 1000 }), EMAIL, "123456", NOW, SECRET)).toBe("consumed");
  });
});

describe("normalization", () => {
  it("normalizes emails to the account key", () => {
    expect(normalizeEmail("  Pumper@Example.COM ")).toBe("pumper@example.com");
    expect(normalizeEmail("a+tag@sub.example.co")).toBe("a+tag@sub.example.co");
    for (const bad of ["", "nope", "a@b", "@example.com", "a@@example.com", "a b@example.com", 42, null]) {
      expect(normalizeEmail(bad)).toBeNull();
    }
    expect(normalizeEmail(`${"a".repeat(65)}@example.com`)).toBeNull();
  });
  it("normalizes pasted codes", () => {
    expect(normalizeCode(" 123 456 ")).toBe("123456");
    expect(normalizeCode("123-456")).toBe("123456");
    expect(normalizeCode("12345")).toBeNull();
    expect(normalizeCode("12345a")).toBeNull();
    expect(normalizeCode(undefined)).toBeNull();
  });
});
