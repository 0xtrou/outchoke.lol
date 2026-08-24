"use client";

import { useEffect, useState } from "react";
import { Share2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareSheet } from "@/components/ShareSheet";
import { GiftBar } from "@/components/GiftBar";
import { buzz } from "@/lib/sfx";
import type { RankedProject } from "@/lib/types";

/**
 * The feed's action row, verbatim, for the details page bottom:
 * [PUMP IT 💸] [⚡ tap] [share] — pump opens the real gift panel here too.
 */
export function DetailsActions({ project }: { project: RankedProject }) {
  const [shareOpen, setShareOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [clientId, setClientId] = useState("");

  useEffect(() => {
    try {
      setClientId(localStorage.getItem("outdoor-client") ?? "");
    } catch {
      /* private mode */
    }
  }, []);

  function tap() {
    buzz(20);
    fetch("/api/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id, n: 1 }),
      keepalive: true,
    }).catch(() => {});
  }

  return (
    <>
      <div className="mx-auto mt-4 flex w-full max-w-xs items-stretch justify-center gap-2">
        <Button
          size="lg"
          onClick={() => {
            fetch("/api/metric", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ projectId: project.id, kind: "pump" }),
              keepalive: true,
            }).catch(() => {});
            setGiftOpen(true);
          }}
          className="pump-pulse h-13 flex-1 rounded-full px-6 text-base font-black uppercase tracking-tight"
        >
          pump it 💸
        </Button>
        <button
          onPointerDown={tap}
          className="glass flex w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-hot/60 bg-hot/15 transition-transform duration-75 active:scale-90"
          aria-label={`tap hype for ${project.name}`}
        >
          <span className="text-2xl leading-none" aria-hidden>
            ⚡
          </span>
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            tap
          </span>
        </button>
        <button
          onClick={() => setShareOpen(true)}
          className="glass flex w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-primary/50 bg-primary/10 transition-transform active:scale-90"
          aria-label={`share ${project.name}`}
        >
          <Share2 className="size-5 text-primary" />
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            share
          </span>
        </button>
      </div>

      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
      <GiftBar project={project} clientId={clientId} open={giftOpen} onOpenChange={setGiftOpen} />
    </>
  );
}
