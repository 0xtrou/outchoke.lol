"use client";

import { useState } from "react";
import { Hand, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareSheet } from "@/components/ShareSheet";
import { ChokeModal } from "@/components/ChokeModal";
import type { RankedProject } from "@/lib/types";

interface StageActionBarProps {
  project: RankedProject;
  onPump: (p: RankedProject) => void;
  onSpark: (p: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
}

/** Mobile bottom bar on feed screens: choke | PUMP | share. Replaces the
 *  floating right-edge rail below lg — the rail stays desktop-only. */
export function StageActionBar({ project, onPump, onSpark, onEngage }: StageActionBarProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const [chokeOpen, setChokeOpen] = useState(false);

  const spark = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onSpark(
      project,
      ((rect.left + rect.width / 2) / window.innerWidth) * 100,
      ((rect.top + rect.height / 2) / window.innerHeight) * 100,
      false
    );
  };

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-[130] flex items-center justify-center gap-4 border-t border-white/10 bg-background/85 px-4 pb-[env(safe-area-inset-bottom)] pt-2.5 backdrop-blur-md lg:hidden">
        <button
          onPointerDown={spark}
          onClick={() => setChokeOpen(true)}
          className="flex size-12 items-center justify-center rounded-full bg-hot text-black shadow-lg shadow-hot/25 transition-transform duration-75 active:scale-90"
          aria-label={`choke ${project.name} — push its price down`}
        >
          <Hand className="size-5" aria-hidden />
        </button>
        <Button
          onClick={() => {
            onEngage(project.id, 1, "pump");
            onPump(project);
          }}
          className="pump-pulse h-12 min-w-32 rounded-full bg-primary px-8 text-base font-black uppercase tracking-tight text-black shadow-lg shadow-primary/25 hover:bg-primary/90"
          aria-label={`pump ${project.name} with usd`}
        >
          pump 💸
        </Button>
        <button
          onClick={() => setShareOpen(true)}
          className="glass flex size-12 items-center justify-center rounded-full border-2 border-primary/50 bg-primary/15 text-primary shadow-lg transition-transform duration-75 active:scale-90"
          aria-label={`share ${project.name}`}
        >
          <Share2 className="size-5" aria-hidden />
        </button>
      </div>

      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
      <ChokeModal project={project} open={chokeOpen} onOpenChange={setChokeOpen} onEngage={onEngage} />
    </>
  );
}
