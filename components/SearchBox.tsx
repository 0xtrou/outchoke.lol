"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { blip } from "@/lib/sfx";
import { fmtInt, toPower } from "@/lib/power";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

import type { ProjectIconKey } from "@/lib/icons";

interface SearchResult {
  id: string;
  name: string;
  domain: string;
  icon: ProjectIconKey;
  tagline: string;
  rank: number;
  usdCents: number;
}

/**
 * Command-palette search over the board. Opens from the nav search button,
 * `/`, or Ctrl/Cmd+K. Backend-scored full-text results; Enter jumps to the
 * project's feed view.
 */
export function SearchBox() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const close = useCallback(() => {
    setOpen(false);
    setQ("");
    setResults([]);
    setSel(0);
  }, []);

  // hotkeys + nav button
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("outchoke-open-search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("outchoke-open-search", onOpen);
    };
  }, [close]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  // debounced backend search
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${BASE_PATH}/api/search?q=${encodeURIComponent(q.trim())}`, { cache: "no-store" });
        const data = (await res.json()) as { results?: SearchResult[] };
        if (!cancelled) {
          setResults(data.results ?? []);
          setSel(0);
        }
      } catch {
        /* offline */
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const go = useCallback(
    (id: string) => {
      blip([660], 0.1, 0.04);
      close();
      // ?src=search marks the arrival so /p/[id] can observe the
      // search→click server-side (same no-beacon contract as views).
      const searched = q.trim().length >= 2;
      router.push(searched ? `/p/${id}?src=search` : `/p/${id}`);
    },
    [close, q, router]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-start justify-center bg-background/70 px-4 pt-24 backdrop-blur-sm"
      onClick={close}
      role="dialog"
      aria-label="search the board"
    >
      <div
        className="glass w-full max-w-lg overflow-hidden rounded-2xl border border-border/60 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === "Enter" && results[sel]) {
                e.preventDefault();
                go(results[sel].id);
              }
            }}
            placeholder="search the wave… (name, domain, vibe)"
            className="w-full bg-transparent text-sm font-bold outline-none placeholder:text-muted-foreground/60"
            aria-label="search query"
          />
          {busy && <span className="size-3 animate-pulse rounded-full bg-primary" aria-hidden />}
        </div>

        <div className="max-h-[50vh] overflow-y-auto no-scrollbar">
          {results.length === 0 && q.trim().length >= 2 && !busy && (
            <p className="px-4 py-6 text-center text-xs font-bold uppercase tracking-widest text-muted-foreground">
              nothing on the board matches “{q}”
            </p>
          )}
          {results.map((r, i) => (
            <button
              key={r.id}
              onClick={() => go(r.id)}
              onMouseEnter={() => setSel(i)}
              className={cn(
                "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
                i === sel ? "bg-primary/10" : "hover:bg-muted/40"
              )}
            >
              <Logo
                projectId={r.id}
                icon={r.icon}
                alt={`${r.name} logo`}
                className="h-8 w-8"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-black uppercase tracking-tight">{r.name}</span>
                  <span className="text-[10px] font-bold text-muted-foreground">#{r.rank}</span>
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {r.tagline || r.domain}
                </span>
              </span>
              <span className="shrink-0 text-sm font-black tabular-nums text-primary">
                {fmtInt(toPower(r.usdCents))}
              </span>
            </button>
          ))}
          {q.trim().length < 2 && (
            <p className="px-4 py-6 text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground/70">
              type 2+ letters · ↑↓ to move · enter to jump · esc to close
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
