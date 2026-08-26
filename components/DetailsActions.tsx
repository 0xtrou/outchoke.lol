"use client";

import { useEffect, useState } from "react";
import { Banknote, Hand, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareSheet } from "@/components/ShareSheet";
import { GiftBar } from "@/components/GiftBar";
import { ChokeModal } from "@/components/ChokeModal";
import { termsDeclined } from "@/components/TermsGate";
import type { RankedProject } from "@/lib/types";

/**
 * The feed's action row, verbatim, for the details page bottom:
 * [pump it] [choke] [share] — pump opens the real gift panel, choke
 * runs the captcha → confirm → visit → reload toll.
 *
 * Declined users get the share button only — pump/choke/gift are money
 * surfaces and consent was refused.
 */
export function DetailsActions({ project }: { project: RankedProject }) {
  const [shareOpen, setShareOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [chokeOpen, setChokeOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    try {
      setClientId(localStorage.getItem("outchoke-client") ?? "");
    } catch {
      /* private mode */
    }
    if (termsDeclined()) setDeclined(true);
  }, []);

  if (declined) {
    return (
      <>
        <div className="mx-auto mt-4 flex w-full max-w-xs items-stretch justify-center gap-2">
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
      </>
    );
  }

  return (
    <>
      <div className="mx-auto mt-4 flex w-full max-w-xs items-stretch justify-center gap-2">
        <Button
          size="lg"
          onClick={() => setGiftOpen(true)}
          className="pump-pulse h-13 flex-1 rounded-full px-6 text-base font-black uppercase tracking-tight"
        >
          <Banknote aria-hidden className="size-4" /> pump it
        </Button>
        <button
          onClick={() => setChokeOpen(true)}
          className="glass flex w-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-hot/60 bg-hot/15 transition-transform duration-75 active:scale-90"
          aria-label={`choke ${project.name} — push its price down`}
        >
          <Hand aria-hidden className="size-5 text-hot" />
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            choke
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
      <ChokeModal project={project} open={chokeOpen} onOpenChange={setChokeOpen} />
      <GiftBar project={project} clientId={clientId} open={giftOpen} onOpenChange={setGiftOpen} />
    </>
  );
}
