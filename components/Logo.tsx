"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
  projectId: string;
  emoji: string;
  alt: string;
  /** sizing (h-/w-) + optional extra classes for the glass wrapper */
  className?: string;
  /** fallback emoji size when the site has no logo */
  emojiClassName?: string;
}

/**
 * Product logo in an Apple liquid-glass tile: padded glassy container,
 * specular top highlight, inner rim light, deep drop shadow, and a slight
 * saturate/contrast lift on the icon so it reads 3D. Emoji fallback gets the
 * same tile.
 */
export function Logo({ projectId, emoji, alt, className, emojiClassName }: LogoProps) {
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={cn(
        "glass-logo relative inline-flex items-center justify-center rounded-[28%] p-[14%]",
        className
      )}
    >
      {failed ? (
        <span className={cn("select-none leading-none", emojiClassName)} aria-hidden>
          {emoji}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/logo/${encodeURIComponent(projectId)}`}
          alt={alt}
          onError={() => setFailed(true)}
          loading="lazy"
          draggable={false}
          className="h-full w-full object-contain"
          style={{
            filter:
              "saturate(1.2) contrast(1.06) drop-shadow(0 2px 6px rgba(0,0,0,0.45)) drop-shadow(0 1px 1px rgba(255,255,255,0.15))",
          }}
        />
      )}
      {/* specular highlight + bottom sheen */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[28%] bg-gradient-to-b from-white/30 via-transparent to-white/10"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-[18%] top-[6%] h-[22%] rounded-full bg-white/35 blur-[1px]"
      />
    </span>
  );
}
