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
    // get_prompt_text returns a SCALAR text — PostgREST delivers it as a bare
    // JSON string, not a rowset. Normalize both shapes defensively.
    const res = await rpc<unknown>("get_prompt_text", { p_id: id, p_kind: kind });
    if (typeof res === "string") return res;
    if (Array.isArray(res)) {
      const first = res[0] as { get_prompt_text?: string } | undefined;
      return String(first?.get_prompt_text ?? "");
    }
    return "";
  } catch {
    return "";
  }
}
