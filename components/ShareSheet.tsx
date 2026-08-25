"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { RankedProject } from "@/lib/types";

interface ShareSheetProps {
  project: RankedProject;
  onClose: () => void;
}

function shareText(project: RankedProject): string {
  const usd = (project.usdCents / 100).toLocaleString("en-US");
  return `${project.emoji} ${project.name} is #${project.rank} on OUTCHOKE.LOL with $${usd} pumped — the internet's leaderboard. money talks, the rest walks.`;
}

function shareUrl(project: RankedProject): string {
  return `${window.location.origin}/p/${project.id}`;
}

/** Platform share targets — the feed view (/p/{id}) is the canonical share URL. */
export function ShareSheet({ project, onClose }: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const text = shareText(project);
  const url = shareUrl(project);
  const enc = encodeURIComponent;

  const targets: Array<{ label: string; emoji: string; href?: string; action?: () => void }> = [
    {
      label: "X",
      emoji: "𝕏",
      href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`,
    },
    {
      label: "Telegram",
      emoji: "✈️",
      href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`,
    },
    {
      label: "WhatsApp",
      emoji: "💬",
      href: `https://wa.me/?text=${enc(`${text} ${url}`)}`,
    },
    {
      label: "Reddit",
      emoji: "👽",
      href: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(text)}`,
    },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      toast.success("copied. go shill.");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("copy failed — grab it from the address bar");
    }
  }

  async function nativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `${project.name} on OUTCHOKE.LOL`, text, url });
        onClose();
      } catch {
        /* dismissed */
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-background/70 px-6 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-label={`share ${project.name}`}
    >
      <div
        className="glass w-full max-w-sm rounded-3xl border border-border/60 p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="mb-3 text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          shill {project.emoji} {project.name} — #{project.rank}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {targets.map((t) => (
            <a
              key={t.label}
              href={t.href}
              target="_blank"
              rel="noopener"
              className="flex size-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border/60 bg-card/60 transition-transform active:scale-90"
              aria-label={`share to ${t.label}`}
            >
              <span className="text-2xl leading-none" aria-hidden>
                {t.emoji}
              </span>
              <span className="text-[9px] font-black uppercase tracking-wider">{t.label}</span>
            </a>
          ))}
          <button
            onClick={copy}
            className="flex size-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border/60 bg-card/60 transition-transform active:scale-90"
            aria-label="copy link"
          >
            <span className="text-2xl leading-none" aria-hidden>
              {copied ? "✅" : "🔗"}
            </span>
            <span className="text-[9px] font-black uppercase tracking-wider">
              {copied ? "copied" : "copy"}
            </span>
          </button>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button
              onClick={nativeShare}
              className="flex size-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-primary/50 bg-primary/10 transition-transform active:scale-90"
              aria-label="more share options"
            >
              <span className="text-2xl leading-none" aria-hidden>
                📤
              </span>
              <span className="text-[9px] font-black uppercase tracking-wider">more</span>
            </button>
          )}
        </div>
        <p className="mt-3 break-all text-center text-[9px] font-bold text-muted-foreground">{url}</p>
      </div>
    </div>
  );
}
