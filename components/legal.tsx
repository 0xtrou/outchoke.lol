import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";

export const LEGAL_UPDATED = "2026-08-25";

/** Shared shell for the legal pages. Same energy as the app, but the words
 *  are plain and binding — this is the page a payment dispute lands on. */
export function LegalPage({
  title,
  emoji,
  children,
}: {
  title: string;
  emoji: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-20 pt-24 sm:px-8">
      <SiteNav />
      <Link
        href="/"
        className="text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground"
      >
        ✋ outchoke<span className="text-primary">.lol</span> · back to the wave
      </Link>

      <h1 className="mt-6 flex items-center gap-3 text-4xl font-black uppercase tracking-tighter">
        <span aria-hidden>{emoji}</span> {title}
      </h1>
      <p className="mt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        last updated {LEGAL_UPDATED}
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground/90 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-black [&_h2]:uppercase [&_h2]:tracking-tight [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>

      <nav className="mt-12 flex flex-wrap gap-3 border-t border-border/60 pt-6 text-xs font-black uppercase tracking-widest">
        <Link href="/terms" className="text-muted-foreground hover:text-primary">terms</Link>
        <span aria-hidden className="text-muted-foreground">·</span>
        <Link href="/privacy" className="text-muted-foreground hover:text-primary">privacy</Link>
        <span aria-hidden className="text-muted-foreground">·</span>
        <Link href="/disclaimer" className="text-muted-foreground hover:text-primary">disclaimer</Link>
      </nav>
    </main>
  );
}
