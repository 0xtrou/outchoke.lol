"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { Label } from "@/components/ui/label";
import { blip } from "@/lib/sfx";
import { cn } from "@/lib/utils";

/**
 * Required 1-5 star rating input shared by PumpSheet (pump) and ChokeModal
 * (choke). No preselected value — the rating only exists if the user picks
 * it; unrated receipts stay unrated everywhere.
 */
export function StarPicker({
  kind,
  value,
  onChange,
}: {
  kind: "pump" | "choke";
  value: number;
  onChange: (n: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const hot = kind === "choke";

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`stars-${kind}`} className="text-xs text-muted-foreground">
        rate your {hot ? "choke" : "pump"} (required — rides the receipt)
      </Label>
      <div
        id={`stars-${kind}`}
        role="radiogroup"
        aria-label={`${kind} rating`}
        className="flex items-center gap-1"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= shown;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(n)}
              onFocus={() => setHover(n)}
              onBlur={() => setHover(0)}
              onClick={() => {
                onChange(n);
                blip([660], 0.07, 0.05);
              }}
              className={cn(
                "rounded-lg p-1 transition-all duration-150 active:scale-90",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                hot ? "focus-visible:ring-hot/60" : "focus-visible:ring-primary/60"
              )}
            >
              <Star
                className={cn(
                  "size-7 transition-colors duration-150",
                  active
                    ? hot
                      ? "fill-hot text-hot drop-shadow-[0_0_8px_rgba(255,46,120,0.45)]"
                      : "fill-primary text-primary drop-shadow-[0_0_8px_var(--color-primary)]"
                    : "text-muted-foreground/35"
                )}
                strokeWidth={2}
              />
            </button>
          );
        })}
        {shown > 0 && (
          <span
            className={cn(
              "ml-1.5 text-xs font-black uppercase tracking-widest tabular-nums",
              hot ? "text-hot" : "text-primary"
            )}
          >
            {shown}/5
          </span>
        )}
      </div>
    </div>
  );
}
