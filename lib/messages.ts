import { rpc, supabaseEnabled } from "./supabase";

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
  if (!Number.isInteger(id) || id <= 0 || !supabaseEnabled) return "";
  try {
    const rows = await rpc<{ get_prompt_text: string }[]>("get_prompt_text", {
      p_id: id,
      p_kind: kind,
    });
    return String(Array.isArray(rows) && rows[0]?.get_prompt_text ? rows[0].get_prompt_text : "");
  } catch {
    return "";
  }
}
