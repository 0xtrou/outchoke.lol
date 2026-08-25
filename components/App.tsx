"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Hand, Menu } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { TopBar } from "@/components/TopBar";
import { StageSidebar } from "@/components/StageSidebar";
import { Feed } from "@/components/Feed";
import { Leaderboard } from "@/components/Leaderboard";
import { ActivityTicker, type TickerEntry } from "@/components/ActivityTicker";
import { GiftBar } from "@/components/GiftBar";
import { EffectsLayer, type EffectsHandle } from "@/components/EffectsLayer";
import { TermsGate, termsAccepted, termsDeclined } from "@/components/TermsGate";
import { Ticker } from "@/components/Ticker";
import { SearchBox } from "@/components/SearchBox";
import { useLive } from "@/hooks/useLive";
import { emitChokeConfirmed } from "@/lib/chokeWatch";
import { useBoardEngine } from "@/hooks/useBoardEngine";
import { blip, buzz } from "@/lib/sfx";
import { tickChart } from "@/lib/chartTick";
import { isTickerEvent, tickerEntryFrom } from "@/lib/tickerText";
import type { LiveEvent, RankedProject } from "@/lib/types";

// Rarely-opened modal — keep its module (form, inputs, dialog) out of the
// initial chunk. Loads on first open.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

export function App({
  initialView = "feed",
  initialFocusId,
  immersive = false,
}: {
  initialView?: "feed" | "ranks";
  initialFocusId?: string;
  immersive?: boolean;
}) {
  const router = useRouter();
  const fxRef = useRef<EffectsHandle>(null);
  const [feedIds, setFeedIds] = useState<string[]>([]);
  const [view, setView] = useState<"feed" | "ranks">(initialView);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftTarget, setGiftTarget] = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [ticker, setTicker] = useState<TickerEntry[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [gateOpen, setGateOpen] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(initialFocusId ?? null);
  // Escape hatch: if the first snapshot never lands, offer a retry instead
  // of spinning forever.
  const [slowLoad, setSlowLoad] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlowLoad(true), 12_000);
    return () => clearTimeout(t);
  }, []);

  const clientIdRef = useRef("");

  const pushTicker = useCallback((entry: TickerEntry) => {
    setTicker((prev) => [entry, ...prev].slice(0, 12));
  }, []);

  // Worker-owned board state; derived output (ticker rows, banners, chart
  // ticks) commits here — one callback per folded batch, not per event.
  const boardRef = useRef<RankedProject[]>([]);
  const engine = useBoardEngine((out) => {
    boardRef.current = out.board;
    if (out.ticker.length) {
      setTicker((prev) => [...out.ticker.slice(0, 4), ...prev].slice(0, 12));
    }
    for (const b of out.banners) fxRef.current?.banner(b.text);
    for (const id of out.chartTicks) tickChart(id);
  });
  const board = engine.board;
  boardRef.current = board;

  // Affiliate: ?ref=project domain captured once, persisted, attached to checkouts.
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref && /^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]{0,61})+$/i.test(ref)) {
        localStorage.setItem("outchoke-ref", ref.toLowerCase());
      }
    } catch {
      /* private mode */
    }
  }, []);

  // First-load legal gate. Declined users are hard-blocked: ranks-only view,
  // no gate re-show, no arena — until they clear site storage themselves.
  useEffect(() => {
    const d = termsDeclined();
    setDeclined(d);
    setGateOpen(!d && !termsAccepted());
    const onAccepted = () => {
      setDeclined(false);
      setGateOpen(false);
    };
    const onDeclined = () => {
      setDeclined(true);
      setGateOpen(false);
    };
    window.addEventListener("outchoke-terms-accepted", onAccepted);
    window.addEventListener("outchoke-terms-declined", onDeclined);
    return () => {
      window.removeEventListener("outchoke-terms-accepted", onAccepted);
      window.removeEventListener("outchoke-terms-declined", onDeclined);
    };
  }, []);

  // Immersive chrome lives in-tree and needs its own listener; non-immersive
  // screens get the modal + listener from TopBar itself.
  useEffect(() => {
    if (!immersive) return;
    const open = () => setSubmitOpen(true);
    window.addEventListener("outchoke-open-submit", open);
    return () => window.removeEventListener("outchoke-open-submit", open);
  }, [immersive]);

  // Client-side SEO sync: the active slide also owns the document head —
  // title, description, canonical, and all OG/Twitter tags update as the
  // user scrolls, matching the SSR metadata of /p/{id} exactly. (Crawlers
  // read the SSR layer; this fixes what the live user sees: tab title,
  // bookmarks, share intents.)
  useEffect(() => {
    const setMeta = (sel: string, attr: string, value: string) => {
      // Next hoists metadata into <body> after hydration — query the
      // whole document, not document.head.
      const el = document.querySelector(sel);
      if (el) el.setAttribute(attr, value);
    };
    const base = window.location.origin;
    const p = activeId ? boardRef.current.find((x) => x.id === activeId) : null;

    if (view === "ranks") {
      document.title = "THE RANKS — every .lol site ranked by USD pumped · OUTCHOKE.LOL";
      setMeta('meta[name="description"]', "content", "the live leaderboard for anything with a url: who's #1, who's dethroning the house. ranked by real dollars.");
      setMeta('link[rel="canonical"]', "href", `${base}/ranks`);
      setMeta('meta[property="og:url"]', "content", `${base}/ranks`);
      setMeta('meta[property="og:title"]', "content", "THE RANKS · OUTCHOKE.LOL");
      setMeta('meta[property="og:image"]', "content", `${base}/ranks/opengraph-image`);
      return;
    }

    if (p) {
      const usd = (p.usdCents / 100).toLocaleString("en-US");
      const desc = `${p.name} (${p.domain}) is #${p.rank} on the internet's leaderboard with $${usd} pumped. watch the market move.`;
      document.title = `${p.emoji} ${p.name} — #${p.rank} · $${usd} pumped`;
      setMeta('meta[name="description"]', "content", desc);
      setMeta('link[rel="canonical"]', "href", `${base}/p/${p.id}`);
      setMeta('meta[property="og:url"]', "content", `${base}/p/${p.id}`);
      setMeta('meta[property="og:title"]', "content", `${p.name} — #${p.rank} on OUTCHOKE.LOL`);
      setMeta('meta[property="og:description"]', "content", desc);
      setMeta('meta[property="og:image"]', "content", `${base}/product/${p.id}/details/opengraph-image`);
      setMeta('meta[name="twitter:title"]', "content", `${p.name} — #${p.rank} on OUTCHOKE.LOL`);
      setMeta('meta[name="twitter:description"]', "content", desc);
      setMeta('meta[name="twitter:image"]', "content", `${base}/product/${p.id}/details/opengraph-image`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, view]);

  // TikTok-style URL sync: the active slide owns the address bar
  // (replaceState — scrolling must not spam browser history).
  useEffect(() => {
    if (view !== "feed" || !activeId) return;
    const target = `/p/${activeId}`;
    if (window.location.pathname !== target) {
      window.history.replaceState(null, "", target);
    }
  }, [activeId, view]);

  // Declined users: direct hits on feed URLs (/p/{id}) bounce to /ranks.
  useEffect(() => {
    if (!declined) return;
    if (window.location.pathname.startsWith("/p/")) {
      router.replace("/ranks");
    }
  }, [declined, router]);

  // Vote-flow tracking: returning from /success with ?voted=id scrolls the
  // feed straight to the project they just pumped — nobody gets lost.
  useEffect(() => {
    try {
      const voted = new URLSearchParams(window.location.search).get("voted");
      if (voted && /^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]{0,61})+$/i.test(voted)) {
        setFocusId(voted);
        setView("feed");
        window.history.replaceState({}, "", "/");
        return;
      }
      // Choke form redirects land back here with ?choke=<code> on failure —
      // the popup tab carries them; surface once and clean the URL.
      const code = new URLSearchParams(window.location.search).get("choke");
      if (code) {
        const msgs: Record<string, string> = {
          hands: "choke proof expired. solve the riddle again",
          ghost: "that project left the board",
          tired: "hands are tired — cooldown still running",
          broken: "choke machine broke. try again",
        };
        toast.error(msgs[code] ?? "choke failed");
        window.history.replaceState({}, "", "/");
      }
    } catch {
      /* private mode */
    }
  }, []);

  // Expire ticker entries.
  useEffect(() => {
    const t = setInterval(() => {
      setTicker((prev) => (prev.length ? prev.slice(0, 8) : prev));
    }, 8000);
    return () => clearInterval(t);
  }, []);

  // Replay: the live cursor starts at load time, so history never arrives
  // via SSE/poll — fetch it once and play the last 10 ticker-worthy items
  // into the bottom-left column, staggered like a live burst. No overlap
  // with live events is possible (they're strictly newer).
  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    (async () => {
      try {
        const res = await fetch("/api/events?since=0", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { events: LiveEvent[] };
        const recent = data.events.filter(isTickerEvent).slice(-10);
        const nameOf = (id: string) =>
          boardRef.current.find((p) => p.id === id)?.name ?? id;
        recent.forEach((e, i) => {
          timers.push(
            setTimeout(() => {
              if (cancelled) return;
              const entry = tickerEntryFrom(e, nameOf);
              if (entry) pushTicker(entry);
            }, 900 + i * 420)
          );
        });
      } catch {
        /* offline — live events will fill the ticker instead */
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [pushTicker]);

  // Main thread does FX + sound ONLY — the board fold (totals, re-rank,
  // engagements, ticker text, stats) happens in the board worker and comes
  // back as one batched commit. Nothing heavy runs on the UI thread.
  const handleEvent = useCallback(
    (e: LiveEvent) => {
      if (e.type === "clicks" && e.forClient) {
        emitChokeConfirmed(e.forClient);
      }
      if (e.type === "vote") {
        fxRef.current?.gift(e.tier ?? "spice");
        if (e.forClient && e.forClient === clientIdRef.current) {
          blip([523, 784], 0.3, 0.07);
          buzz([40, 60, 120]);
        }
      }
      if (e.type === "submit") {
        setTimeout(() => setSnapshotVersion((v) => v + 1), 1200);
      }
      engine.pushEvents([e]);
    },
    [engine]
  );

  const live = useLive(handleEvent);
  clientIdRef.current = live.clientId;

  // Adopt snapshots (initial load + resyncs) — straight into the worker.
  useEffect(() => {
    if (!live.snapshot) return;
    engine.adoptSnapshot(live.snapshot.projects);
    setFeedIds(live.snapshot.projects.map((p) => p.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.snapshot]);

  // Request a resync (used after submissions etc.).
  useEffect(() => {
    if (snapshotVersion > 0) live.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshotVersion]);

  const feedProjects = useMemo(() => {
    const byId = new Map(board.map((p) => [p.id, p]));
    const known = feedIds.map((id) => byId.get(id)).filter(Boolean) as RankedProject[];
    const newIds = board.filter((p) => !feedIds.includes(p.id));
    return [...known, ...newIds];
  }, [board, feedIds]);

  const activeProject = useMemo(
    () => board.find((p) => p.id === activeId) ?? null,
    [board, activeId]
  );

  // System-wide stats for the topbar chips: all-time visits + the index.
  const boardStats = useMemo(() => {
    if (!board.length) return undefined;
    const views = board.reduce((a, p) => a + (p.views ?? 0), 0);
    const cents = board.reduce((a, p) => a + p.usdCents, 0);
    const chokes = board.reduce((a, p) => a + p.clicks, 0);
    return { totalViews: views, ppc: cents / Math.max(chokes, 1) / 100 };
  }, [board]);

  const giftProject = useMemo(() => {
    const id = giftTarget ?? activeId;
    return board.find((p) => p.id === id) ?? null;
  }, [board, giftTarget, activeId]);

  // Optimistic engagement bump for metrics that have no SSE echo
  // (outbound link clicks, gift-sheet opens) — snapshot refetch reconciles.
  const handleEngage = useCallback(
    (projectId: string, delta = 1, kind?: "view" | "link" | "pump") => {
      engine.pushEvents([
        {
          id: `opt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          ts: Date.now() * 1024,
          type: "metric",
          projectId,
          n: delta,
          metricKind: kind,
        },
      ]);
    },
    [engine]
  );

  const handlePump = useCallback((p: RankedProject) => {
    setGiftTarget(p.id);
    setGiftOpen(true);
  }, []);

  // Double-tap hearts / choke-button sparks are pure FX — chokes only land
  // through the captcha'd /api/choke flow.
  const handleSpark = useCallback((p: RankedProject, x: number, y: number, doubleTap: boolean) => {
    if (doubleTap) {
      fxRef.current?.burstAt(x, y, ["❤️", "❤️", "🔥"], 7, 30);
      buzz(20);
    } else {
      fxRef.current?.burstAt(x, y, ["✊"], 2, 22);
    }
  }, []);

  if (live.snapshot === null) {
    return (
      <main className="flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <Hand className="floaty size-14 text-primary" aria-hidden />
        <p className="animate-pulse text-sm font-black uppercase tracking-widest text-muted-foreground">
          loading the arena…
        </p>
        {slowLoad && (
          <>
            <p className="mt-2 max-w-xs text-xs text-muted-foreground">
              the wave is unreachable. check ur connection — or the server is napping.
            </p>
            <Button
              onClick={() => window.location.reload()}
              className="mt-3 rounded-full font-black uppercase"
            >
              try again
            </Button>
          </>
        )}
      </main>
    );
  }

  // Declined users: ranks page only. No feed, no topbar actions, no gift
  // bar, no submit, no choke — zero money surfaces. Live board data keeps
  // flowing so the leaderboard itself stays real-time.
  if (declined) {
    return (
      <main className="flex h-[100dvh] flex-col overflow-hidden">
        <div className="mx-auto flex h-full w-full max-w-2xl flex-col p-3 pt-6 sm:p-4">
          <header className="mb-3 shrink-0 rounded-2xl border border-border/60 bg-card/60 p-4 text-center backdrop-blur-sm">
            <Hand className="size-8 text-primary" aria-hidden />
            <h1 className="mt-1 text-lg font-black uppercase tracking-tighter">the ranks</h1>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
              u declined the arena — leaderboard only. this is an internet experiment,
              not a trading platform. every dollar here is a voluntary donation and
              charts are just decoration.
            </p>
          </header>
          <div className={cn("min-h-0 flex-1", immersive && "lg:pl-60")}>
            <Leaderboard projects={board} />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden">
      {immersive ? (
        /* TikTok chrome: the running text IS the top bar — fixed overlay,
           nothing above it. Desktop nav lives in the left rail. */
        <div className="fixed inset-x-0 top-0 z-[120]">
          <Ticker board={board} activity={ticker} />
        </div>
      ) : (
        <>
          <TopBar
            viewers={live.viewers}
            connected={live.connected}
            view={view}
            stats={engine.stats ?? undefined}
            belowTicker
            onViewChange={(v) => {
              // Real URLs: / and /ranks are separate, indexable pages.
              router.push(v === "feed" ? "/" : "/ranks");
            }}
            onSubmitted={() => setSnapshotVersion((v) => v + 1)}
          />
          <Ticker board={board} activity={ticker} />
        </>
      )}

      {immersive && (
        <>
          <StageSidebar stats={engine.stats ?? undefined} />

          {/* TikTok bottom tab bar (mobile) — navigation lives HERE,
              never in a top strip; the running text owns the top. */}
          <nav className="fixed inset-x-0 bottom-0 z-[120] flex items-stretch justify-around border-t border-white/10 bg-background/85 pb-[env(safe-area-inset-bottom)] text-[10px] font-black uppercase tracking-widest backdrop-blur-md lg:hidden">
            <Link href="/" className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground">
              <Hand className="size-4" aria-hidden /> wave
            </Link>
            <Link href="/ranks" className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground">
              <BarChart3 className="size-4" aria-hidden /> ranks
            </Link>
            <button
              onClick={() => setMenuOpen(true)}
              className="flex flex-col items-center gap-0.5 px-4 py-2 text-muted-foreground hover:text-foreground"
              aria-label="open menu"
            >
              <Menu className="size-4" aria-hidden /> more
            </button>
          </nav>

          {menuOpen && (
            <div className="fixed inset-0 z-[200] bg-background/80 backdrop-blur-sm lg:hidden" role="dialog" aria-modal="true">
              <div className="absolute inset-y-0 left-0 w-64 border-r border-border/60 bg-background p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">menu</span>
                  <button onClick={() => setMenuOpen(false)} className="text-xs font-bold text-muted-foreground">close ✕</button>
                </div>
                <StageSidebar
                  stats={engine.stats ?? undefined}
                  mobile
                  onAction={() => setMenuOpen(false)}
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Home = TikTok vertical snap feed (/) · Ranks = fixed no-scroll page (/ranks). */}
      <div className="min-h-0 flex-1">
        {view === "feed" ? (
          <Feed
            immersive={immersive}
            projects={feedProjects}
            activeId={activeId}
            focusId={focusId}
            onActiveChange={setActiveId}
            onPump={handlePump}
            onSpark={handleSpark}
            onEngage={handleEngage}
            onSubmit={() => window.dispatchEvent(new Event("outchoke-open-submit"))}
          />
        ) : (
          <div className="mx-auto h-full w-full max-w-2xl p-3 pt-20">
            <Leaderboard projects={board} onPump={handlePump} />
          </div>
        )}
      </div>

      <ActivityTicker entries={ticker} />

      <GiftBar
        project={giftProject ?? activeProject}
        clientId={live.clientId}
        open={giftOpen}
        onOpenChange={(o) => {
          setGiftOpen(o);
          if (!o) setGiftTarget(null);
        }}
      />

      {immersive && (
        <>
          <SubmitModal
            open={submitOpen}
            onOpenChange={setSubmitOpen}
            onSubmitted={() => setSnapshotVersion((v) => v + 1)}
          />
          <SearchBox />
        </>
      )}

      <EffectsLayer ref={fxRef} />

      {gateOpen && <TermsGate />}
    </main>
  );
}
