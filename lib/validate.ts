/** Input sanitizers — applied server-side before anything touches storage. */

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "anon";
  const s = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 20);
  return s || "anon";
}

export function validDomain(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^[a-z0-9][a-z0-9-]{0,30}\.lol$/.test(s)) return null;
  return s;
}

export function sanitizeTagline(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 80);
  return s;
}

export function validEmoji(raw: unknown): string {
  if (typeof raw !== "string") return "📦";
  const s = raw.trim();
  const re = /^(\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*)$/u;
  if (re.test(s) && [...s].length <= 4) return s;
  return "📦";
}

export function sanitizeClientId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
  return s;
}
