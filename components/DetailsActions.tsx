"use client";

import { useState } from "react";
import { Share2, Zap } from "lucide-react";
import { ShareSheet } from "@/components/ShareSheet";
import { buzz } from "@/lib/sfx";
import type { RankedProject } from "@/lib/types";

/**
 * Feed-style action row for the details page: ⚡ TAP (live click counter +
    server batch) and SHARE (platform sheet). Mirrors the slide's row.
 */
export function DetailsActions({ project, clicks }: { project: RankedProject; clicks: number }) {
  const [tapCount, setTapCount] = useState(clicks);
  const [shareOpen, setShareOpen] = useState(false);

  function tap() {
    setTapCount((c) => c + 1);
    buzz(20);
    fetch("/api/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id, n: 1 }),
      keepalive: true,
    }).catch(() => {});
  }

  return (
    <div className="mt-6 flex w-full max-w-xs items-stretch justify-center gap-2">
      <button
        onPointerDown={tap}
        className="glass flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-hot/60 bg-hot/15 py-3 transition-transform active:scale-95"
        aria-label={`tap hype for ${project.name}`}
      >
        <Zap className="size-5 text-hot" />
        <span className="text-sm font-black uppercase tracking-tight">
          tap <span className="tabular-nums">{tapCount.toLocaleString("en-US")}</span>
        </span>
      </button>
      <button
        onClick={() => setShareOpen(true)}
        className="glass flex w-24 items-center justify-center gap-2 rounded-2xl border-2 border-primary/50 bg-primary/10 py-3 transition-transform active:scale-95"
        aria-label={`share ${project.name}`}
      >
        <Share2 className="size-5 text-primary" />
        <span className="text-sm font-black uppercase tracking-tight">share</span>
      </button>
      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
    </div>
  );
}
