import { first } from "./db/d1";

export type PromptKind = "pump" | "choke";

/**
 * Pool-only messaging: resolve a client-submitted prompt id to its canned
 * text. Returns "" when the id is unknown or kind mismatches — callers treat
 * empty as "no message" and reject.
 */
export async function resolvePromptText(
  promptId: unknown,
  kind: PromptKind
): Promise<string> {
  const id = Number(promptId);
  if (!Number.isInteger(id) || id <= 0) return "";
  try {
    const row = await first<{ text: string }>(
      `SELECT text FROM prompt_messages WHERE id = ? AND kind = ?`,
      id,
      kind
    );
    return row?.text ?? "";
  } catch {
    return "";
  }
}
