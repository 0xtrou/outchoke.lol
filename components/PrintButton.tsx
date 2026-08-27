"use client";

import { Printer } from "lucide-react";

/** Print trigger for the formal receipt document. */
export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-85 print:hidden"
    >
      <Printer className="size-4" aria-hidden />
      Print / Save as PDF
    </button>
  );
}
