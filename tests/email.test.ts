import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_EMAIL_FROM, RESEND_ENDPOINT, buildOtpEmail, sendOtpEmail } from "@/lib/email";

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
});

describe("Resend payload", () => {
  it("builds a short text + html email with the code", () => {
    const p = buildOtpEmail("pumper@example.com", "042917", 10);
    expect(p.from).toBe("outchoke <no-reply@updates.solo.engineer>");
    expect(p.to).toEqual(["pumper@example.com"]);
    expect(p.subject).toContain("042917");
    expect(p.text).toContain("042917");
    expect(p.text).toContain("10 minutes");
    expect(p.html).toContain("042917");
    expect(Object.keys(p).sort()).toEqual(["from", "html", "subject", "text", "to"]);
  });

  it("POSTs JSON to the Resend endpoint with a bearer key", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "x" }), { status: 200 }));
    const ok = await sendOtpEmail("pumper@example.com", "123456", 10, { fetchImpl, apiKey: "re_test" });
    expect(ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(RESEND_ENDPOINT);
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    expect(headers["Content-Type"]).toBe("application/json");
    const body = JSON.parse(String(init.body));
    expect(body.from).toBe(DEFAULT_EMAIL_FROM);
    expect(body.to).toEqual(["pumper@example.com"]);
    expect(body.text).toContain("123456");
  });

  it("uses EMAIL_FROM when set", async () => {
    process.env.EMAIL_FROM = "other <a@b.example>";
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendOtpEmail("p@example.com", "123456", 10, { fetchImpl, apiKey: "re_test" });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).from).toBe("other <a@b.example>");
  });

  it("fails closed without RESEND_API_KEY and never calls fetch", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = vi.fn();
    expect(await sendOtpEmail("p@example.com", "123456", 10, { fetchImpl })).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(err.mock.calls[0][0]).toContain("RESEND_API_KEY");
  });

  it("returns false on a provider rejection", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = vi.fn(async () => new Response("forbidden", { status: 403 }));
    expect(await sendOtpEmail("p@example.com", "123456", 10, { fetchImpl, apiKey: "re_test" })).toBe(false);
  });
});
