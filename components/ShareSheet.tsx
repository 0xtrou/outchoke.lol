"use client";

import { useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import type { LucideIcon } from "lucide-react";
import { AtSign, Check, Link2, MessageCircle, MessagesSquare, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import type { RankedProject } from "@/lib/types";
import { fmtInt, toPower } from "@/lib/power";

interface ShareSheetProps {
  project: RankedProject;
  onClose: () => void;
}

function shareText(project: RankedProject): string {
  const pwr = fmtInt(toPower(project.usdCents));
  return `${project.name} is #${project.rank} on OUTCHOKE.LOL with ${pwr} power pumped — the internet's scoreboard. choke with honor.`;
}

function shareUrl(project: RankedProject): string {
  return `${window.location.origin}${BASE_PATH}/p/${project.id}`;
}

/** Platform share targets — the feed view (/p/{id}) is the canonical share URL. */
export function ShareSheet({ project, onClose }: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const text = shareText(project);
  const url = shareUrl(project);
  const enc = encodeURIComponent;

  const targets: Array<{ label: string; Icon: LucideIcon; href?: string; action?: () => void }> = [
    {
      label: "X",
      Icon: AtSign,
      href: `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`,
    },
    {
      label: "Telegram",
      Icon: Send,
      href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`,
    },
    {
      label: "WhatsApp",
      Icon: MessageCircle,
      href: `https://wa.me/?text=${enc(`${text} ${url}`)}`,
    },
    {
      label: "Reddit",
      Icon: MessagesSquare,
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
          shill {project.name} — #{project.rank}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {targets.map(({ label, Icon, href }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener"
              className="flex size-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border/60 bg-card/60 transition-transform active:scale-90"
              aria-label={`share to ${label}`}
            >
              <Icon className="size-6" aria-hidden />
              <span className="text-[9px] font-black uppercase tracking-wider">{label}</span>
            </a>
          ))}
          <button
            onClick={copy}
            className="flex size-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border/60 bg-card/60 transition-transform active:scale-90"
            aria-label="copy link"
          >
            {copied ? (
              <Check className="size-6 text-primary" aria-hidden />
            ) : (
              <Link2 className="size-6" aria-hidden />
            )}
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
              <Share2 className="size-6" aria-hidden />
              <span className="text-[9px] font-black uppercase tracking-wider">more</span>
            </button>
          )}
        </div>
        <p className="mt-3 break-all text-center text-[9px] font-bold text-muted-foreground">{url}</p>
      </div>
    </div>
  );
}
