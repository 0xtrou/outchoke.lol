"use client";

import { useState } from "react";
import { Banknote, Hand, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareSheet } from "@/components/ShareSheet";
import { ChokeModal } from "@/components/ChokeModal";
import { useTermsDeclined } from "@/components/TermsGate";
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
  const declined = useTermsDeclined();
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
      <div className="fixed inset-x-0 bottom-0 z-[130] flex items-center justify-center gap-3 border-none border-white/10 bg-background/85 px-3 p-3 backdrop-blur-md lg:hidden">
        {!declined && (
        <button
          onPointerDown={spark}
          onClick={() => setChokeOpen(true)}
          className="flex size-10 items-center justify-center rounded-full border-2 border-hot bg-hot text-black transition-transform duration-75 active:scale-90"
          aria-label={`choke ${project.name} — push its price down`}
        >
          <Hand className="size-4" aria-hidden />
        </button>
        )}
        {!declined && (
        <Button
          onClick={() => {
            onEngage(project.id, 1, "pump");
            onPump(project);
          }}
          className="pump-pulse h-10 min-w-28 rounded-full border-2 border-primary bg-primary px-6 text-sm font-black uppercase tracking-tight text-black hover:bg-primary/90"
          aria-label={`pump ${project.name} up the board`}
        >
          <Banknote aria-hidden className="size-4" /> pump
        </Button>
        )}
        <button
          onClick={() => setShareOpen(true)}
          className="glass flex size-10 items-center justify-center rounded-full border-2 border-primary bg-primary/15 text-primary transition-transform duration-75 active:scale-90"
          aria-label={`share ${project.name}`}
        >
          <Share2 className="size-4" aria-hidden />
        </button>
      </div>

      {shareOpen && <ShareSheet project={project} onClose={() => setShareOpen(false)} />}
      {!declined && <ChokeModal project={project} open={chokeOpen} onOpenChange={setChokeOpen} onEngage={onEngage} />}
    </>
  );
}
