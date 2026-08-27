import Link from "next/link";

/**
 * The single, canonical micro-disclaimer shown wherever money actions live.
 * Professional tone by design — this is the line screenshots crop.
 * One source of truth: edit here, every surface updates.
 */
export function LegalNote({ className = "" }: { className?: string }) {
  return (
    <p
      className={`text-[10px] leading-relaxed text-muted-foreground ${className}`}
    >
      Entertainment experiment · not a trading platform · ranks move with spent credits · pumps are final
      credits have no cash value · non-refundable · charts decorative · 18+
      · you are financially responsible for your own actions.{" "}
      <Link href="/terms" className="underline hover:text-foreground">
        terms
      </Link>{" "}
      ·{" "}
      <Link href="/privacy" className="underline hover:text-foreground">
        privacy
      </Link>{" "}
      ·{" "}
      <Link href="/disclaimer" className="underline hover:text-foreground">
        disclaimer
      </Link>
    </p>
  );
}
