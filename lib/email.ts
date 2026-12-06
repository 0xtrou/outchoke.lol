/**
 * Transactional email via the Resend HTTP API (raw fetch, no SDK).
 *
 * Env (server-only):
 *   RESEND_API_KEY — required; missing = fail closed (no send, loud log)
 *   EMAIL_FROM     — optional, defaults to DEFAULT_EMAIL_FROM
 */

export const RESEND_ENDPOINT = "https://api.resend.com/emails";
export const DEFAULT_EMAIL_FROM = "outchoke <no-reply@updates.solo.engineer>";

export interface ResendPayload {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}

/** The sign-in code email. Short, plain, no tracking, no links to click. */
export function buildOtpEmail(to: string, code: string, ttlMin: number, from: string = DEFAULT_EMAIL_FROM): ResendPayload {
  const text = [
    `your outchoke sign-in code: ${code}`,
    "",
    `it expires in ${ttlMin} minutes and works once.`,
    "didn't ask for it? ignore this email — nothing happens without the code.",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111">
<p style="margin:0 0 12px;font-size:14px">your outchoke sign-in code:</p>
<p style="margin:0 0 16px;font-size:32px;font-weight:800;letter-spacing:6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${code}</p>
<p style="margin:0 0 8px;font-size:13px;color:#444">it expires in ${ttlMin} minutes and works once.</p>
<p style="margin:0;font-size:12px;color:#777">didn't ask for it? ignore this email — nothing happens without the code.</p>
</body></html>`;
  return { from, to: [to], subject: `${code} is your outchoke sign-in code`, text, html };
}

export function resendRequest(payload: ResendPayload, apiKey: string): { url: string; init: RequestInit } {
  return {
    url: RESEND_ENDPOINT,
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    },
  };
}

export async function sendOtpEmail(
  to: string,
  code: string,
  ttlMin: number,
  deps: { fetchImpl?: typeof fetch; apiKey?: string; from?: string } = {}
): Promise<boolean> {
  const apiKey = deps.apiKey ?? process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[email] RESEND_API_KEY is not set — sign-in codes cannot be sent");
    return false;
  }
  const from = deps.from ?? (process.env.EMAIL_FROM || DEFAULT_EMAIL_FROM);
  const { url, init } = resendRequest(buildOtpEmail(to, code, ttlMin, from), apiKey);
  try {
    const res = await (deps.fetchImpl ?? fetch)(url, init);
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[email] resend rejected send: ${res.status} ${body.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] resend request failed", err);
    return false;
  }
}
