import Link from "next/link";
import { Hand } from "lucide-react";
import { cn } from "@/lib/utils";

/** OUTCHOKE.LOL wordmark — home link used in the sidebar and the mobile
 *  ticker row. */
export function BrandLogo({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label="OUTCHOKE.LOL home"
      className={cn("flex items-center gap-2", className)}
    >
      <Hand className="size-6 shrink-0 text-primary" aria-hidden />
      <span className="text-sm font-black leading-none tracking-tighter">
        OUTCHOKE<span className="text-primary">.LOL</span>
      </span>
    </Link>
  );
}
