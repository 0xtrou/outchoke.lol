"use client";

import Link from "next/link";
import { Search, Hand } from "lucide-react";

/**
 * Immersive /p/ chrome — the entire top bar is a brand escape hatch and a
 * search trigger. Nothing else: the stage IS the interface.
 */
export function TikTokBar() {
  return (
    <div className="fixed inset-x-0 top-0 z-[120] flex items-center justify-between px-4 pt-3 sm:px-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-background/90 to-transparent" aria-hidden />
      <Link
        href="/"
        aria-label="OUTCHOKE.LOL home"
        className="relative flex size-10 items-center justify-center rounded-full bg-background/40 backdrop-blur-sm transition-transform hover:scale-105"
      >
        <Hand className="size-5 text-primary" aria-hidden />
      </Link>
      <button
        onClick={() => window.dispatchEvent(new Event("outchoke-open-search"))}
        aria-label="search the board"
        className="relative flex size-10 items-center justify-center rounded-full bg-background/40 backdrop-blur-sm transition-transform hover:scale-105"
      >
        <Search className="size-5" aria-hidden />
      </button>
    </div>
  );
}
