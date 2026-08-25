"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { Menu, Moon, Plus, Search, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DrawerNav } from "@/components/Nav";
import { SearchBox } from "@/components/SearchBox";
import { termsDeclined } from "@/components/TermsGate";

// Rarely-opened modal — keep its module out of the initial chunk, same as App.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

/**
 * Standalone-page navbar: same shell as TopBar but without live data
 * (viewers/index chips) — legal pages, about, stats, details, pumper pages.
 * Declined devices get zero money surfaces: no submit button, no modal.
 */
export function SiteNav() {
  const { theme, setTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  // SSR-safe default: money surfaces stay hidden until the client proves consent.
  const [declined, setDeclined] = useState(true);

  useEffect(() => {
    setDeclined(termsDeclined());
    const openSubmit = () => setSubmitOpen(true);
    window.addEventListener("outchoke-open-submit", openSubmit);
    return () => window.removeEventListener("outchoke-open-submit", openSubmit);
  }, []);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 pt-safe">
        <div className="pointer-events-none absolute inset-0 h-24 bg-gradient-to-b from-background via-background/80 to-transparent" />
        <div className="relative flex items-center justify-between gap-2 px-3 pt-2 sm:px-5">
          <Link href="/" className="flex items-center gap-1.5 text-left" aria-label="OUTCHOKE.LOL home">
            <span className="text-2xl" aria-hidden>
              ✋
            </span>
            <span className="hidden text-lg font-black tracking-tighter sm:inline">
              OUTCHOKE<span className="text-primary">.LOL</span>
            </span>
          </Link>

          {/* desktop inline links */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="primary">
            {[
              { href: "/", label: "the wave" },
              { href: "/ranks", label: "the ranks" },
              { href: "/u", label: "pumper ranks" },
              { href: "/about", label: "about" },
              { href: "/how-it-works", label: "how it works" },
            ].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-full px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="hidden size-9 rounded-full lg:inline-flex"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="toggle theme"
            >
              <Sun className="size-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="hidden size-9 rounded-full lg:inline-flex"
              onClick={() => window.dispatchEvent(new Event("outchoke-open-search"))}
              aria-label="search the board"
            >
              <Search className="size-4" />
            </Button>

            {!declined && (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  className="hidden size-9 rounded-full lg:inline-flex"
                  onClick={() => setSubmitOpen(true)}
                  aria-label="submit a site"
                >
                  <Plus className="size-4" />
                </Button>
                <Button
                  size="sm"
                  className="hidden rounded-full font-black lg:inline-flex"
                  onClick={() => setSubmitOpen(true)}
                  aria-label="submit a site"
                >
                  <Plus className="size-4" />
                  SITE
                </Button>
              </>
            )}

            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="size-9 rounded-full lg:hidden" aria-label="menu">
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-4">
                <SheetHeader className="sr-only">
                  <SheetTitle>navigation</SheetTitle>
                </SheetHeader>
                <DrawerNav onAction={() => setDrawerOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <SearchBox />
      {!declined && (
        <SubmitModal open={submitOpen} onOpenChange={setSubmitOpen} onSubmitted={() => {}} />
      )}
    </>
  );
}
