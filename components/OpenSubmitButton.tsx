"use client";

import { Plus } from "lucide-react";

/** Fires the global open-submit event StageChrome owns — same channel the
 *  sidebar button uses, so the modal works from any server-rendered page. */
export function OpenSubmitButton({ label }: { label?: string }) {
  return (
    <button
      onClick={() => window.dispatchEvent(new Event("outchoke-open-submit"))}
      className="flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-black uppercase tracking-wider text-black transition-transform hover:scale-[1.02]"
    >
      <Plus className="size-4" aria-hidden />
      {label ?? "submit your site"}
    </button>
  );
}
