/**
 * Minimal Supabase REST client. Plain fetch, no SDK — service-key only.
 * Every table carries RLS with zero policies: anon/authed see nothing,
 * this key bypasses RLS. It must never reach a client bundle.
 */

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabaseEnabled = Boolean(url && key);

export async function call(path: string, init: RequestInit): Promise<Response> {
  if (!supabaseEnabled) throw new Error("supabase not configured");
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key!,
      Authorization: `Bearer ${key!}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

/** Call a Postgres function: rpc<T>("board", { p_limit: 96 }). */
export async function rpc<T = unknown>(fn: string, body?: unknown): Promise<T> {
  const res = await call(`rpc/${fn}`, { method: "POST", body: JSON.stringify(body ?? {}) });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`supabase ${fn}: ${res.status} ${detail.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

/** Table read: rest<Project[]>("projects", { id: "eq.outchoke.lol" }). */
export async function rest<T = unknown>(
  table: string,
  filters: Record<string, string> = {}
): Promise<T> {
  const qs = new URLSearchParams(filters);
  const res = await call(`${table}?${qs.toString()}`, { method: "GET" });
  if (!res.ok) {
    throw new Error(`supabase ${table}: ${res.status}`);
  }
  return (await res.json()) as T;
}
