"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(label ? `${label} copied` : "copied. go ship it.");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("copy failed — grab it manually");
    }
  }

  return (
    <div className="relative">
      <code className="block overflow-x-auto rounded-lg bg-muted/60 p-2 pr-10 text-[10px] leading-relaxed">
        {code}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`copy${label ? ` ${label}` : ""} snippet`}
        className="absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-md border border-border/60 bg-background/85 text-muted-foreground transition-transform active:scale-90 hover:text-foreground"
      >
        {copied ? (
          <Check aria-hidden className="size-3.5 text-primary" strokeWidth={3} />
        ) : (
          <Copy aria-hidden className="size-3.5" />
        )}
      </button>
    </div>
  );
}
