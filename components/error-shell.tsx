import type { ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { cn } from "@/lib/utils";

export type ErrorAccent = "primary" | "hot" | "destructive";

const accentGrad: Record<ErrorAccent, string> = {
  primary: "from-primary to-hot",
  hot: "from-hot to-destructive",
  destructive: "from-destructive to-hot",
};

/** Content-general error layout shared by 404/403/401/500 surfaces.
 *  Centers against the FULL viewport (no page-shell sidebar padding) on
 *  desktop and mobile; branding = the exact BrandLogo component; copy is
 *  universal — no product-specific language lives in here. */
export function ErrorShell({
  code,
  label,
  headline,
  sub,
  accent = "primary",
  details,
  actions,
}: {
  code: string;
  label: string;
  headline: string;
  sub: string;
  accent?: ErrorAccent;
  /** Neutral rows rendered inside the card (e.g. digest on 500). */
  details?: ReactNode;
  /** Action buttons/links under the card. */
  actions?: ReactNode;
}) {
  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className="absolute left-1/2 top-[-10rem] h-[22rem] w-[22rem] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, color-mix(in oklab, var(--primary) 15%, transparent) 0%, transparent 72%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "linear-gradient(color-mix(in oklab, var(--border) 42%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--border) 42%, transparent) 1px, transparent 1px)",
            backgroundSize: "72px 72px",
            maskImage: "linear-gradient(to bottom, black 0%, black 62%, transparent 100%)",
          }}
        />
      </div>

      <div className="flex w-full max-w-[26rem] animate-in flex-col items-center fade-in slide-in-from-bottom-6 duration-700">
        <BrandLogo className="scale-125" />

        <h1 className="sr-only">{`${code} ${headline}`}</h1>

        <div className="mt-10 text-center">
          <div
            className={cn(
              "select-none bg-gradient-to-b bg-clip-text text-[clamp(5.5rem,18vw,10.5rem)] font-black leading-none tracking-[-0.12em] text-transparent text-glow tabular-nums motion-safe:animate-[floaty_7s_ease-in-out_infinite]",
              accentGrad[accent]
            )}
          >
            {code}
          </div>
          <p className="mt-4 text-sm font-medium text-muted-foreground sm:text-base">{sub}</p>
        </div>

        <section className="mt-8 w-full overflow-hidden rounded-[var(--radius)] border-2 border-dashed border-border bg-card px-4 py-4">
          <div className="flex items-center justify-between gap-3 border-b border-dashed border-border/70 pb-3">
            <span className="text-[0.65rem] font-black uppercase tracking-[0.32em] text-muted-foreground">
              {headline}
            </span>
            <span className="shrink-0 rounded-full border-2 border-border bg-secondary px-3 py-1 text-[0.65rem] font-black uppercase tracking-[0.24em] text-secondary-foreground">
              {label}
            </span>
          </div>
          {details ? <div className="mt-1">{details}</div> : null}
        </section>

        {actions ? (
          <nav aria-label="error actions" className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {actions}
          </nav>
        ) : null}
      </div>
    </main>
  );
}

/** Neutral dotted-leader row used inside ErrorShell cards. */
export function ErrorRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-end gap-3 py-2 text-sm">
      <span className="shrink-0 text-[0.68rem] font-black uppercase tracking-[0.32em] text-muted-foreground">
        {k}
      </span>
      <span aria-hidden className="mb-[0.35em] min-w-0 flex-1 border-b border-dotted border-border/80" />
      <span className="shrink-0 text-right font-semibold text-foreground">{v}</span>
    </div>
  );
}
