/**
 * Content-moderation gate for receipt quotes (pump + choke). Quotes come from
 * our own lore deck, so this mostly guards against poisoned prompt rows —
 * short, defensible regex list — good-faith moderation, not perfection.
 * Zero deps, matched case-insensitively, no DB round-trip.
 */
export const REJECT_HINT = "that quote didn't pass the vibe check. shuffle n try again";

const BLOCKED: RegExp[] = [
  // hard slurs
  /\bn[i1]gg/i,
  /\bf[a4]gg/i,
  /\bk[i1]ke\b/i,
  /\btr[a4]nn(y|ie)/i,
  /\bch[i1]nk\b/i,
  /\bwetb[a4]ck\b/i,
  // credible threats
  /\bi('|')?m going to (kill|hurt|find|rape)/i,
  /\b(kill|rape|hang|shoot|stab) (you|u|him|her|them)\b/i,
  /\bdoxx/i,
  /pedophil/i,
  // spam vectors on paid receipts
  /\b(airdrop|presale|rug\s?pull|ca:\s*0x[a-f0-9]{6,})\b/i,
  /(t\.me\/|discord\.gg\/)/i,
];

export function rejectable(msg: string): boolean {
  return BLOCKED.some((re) => re.test(msg));
}
