"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import dynamic from "next/dynamic";
import { Hand } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toPower } from "@/lib/power";
import { Button } from "@/components/ui/button";
import { StageChrome } from "@/components/StageChrome";
import { StageActionBar } from "@/components/StageActionBar";
import { Feed } from "@/components/Feed";
import { PumpSheet } from "@/components/PumpSheet";
import { EffectsLayer, type EffectsHandle } from "@/components/EffectsLayer";
import { TermsGate, termsAccepted, termsDeclined } from "@/components/TermsGate";
import { useLive } from "@/hooks/useLive";
import { emitChokeConfirmed } from "@/lib/chokeWatch";
import { useBoardEngine } from "@/hooks/useBoardEngine";
import { blip, buzz } from "@/lib/sfx";
import { tickChart } from "@/lib/chartTick";
import { primeTickerEntries, suspendPrivateTicker } from "@/components/SiteTickers";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import type { TickerEntry } from "@/components/ActivityTicker";
import type { LiveEvent, RankedProject, Snapshot } from "@/lib/types";

// Ranks table never renders on feed entry — kept out of the first-paint chunk.
const Leaderboard = dynamic(
  () => import("@/components/Leaderboard").then((m) => m.Leaderboard),
  {
    ssr: false,
    loading: () => <div className="h-full animate-pulse rounded-xl bg-white/[0.03]" />,
  }
);

export function App(props: Parameters<typeof AppInner>[0]) {
  return (
    <ErrorBoundary>
      <AppInner {...props} />
    </ErrorBoundary>
  );
}

function AppInner({
  initialView = "feed",
  initialFocusId,
  initialSnapshot,
}: {
  initialView?: "feed" | "ranks";
  initialFocusId?: string;
  /** SSR board — viewport paints the real slide on first byte (X.com-style). */
  initialSnapshot?: Snapshot;
}) {
  const fxRef = useRef<EffectsHandle>(null);
  const [feedIds, setFeedIds] = useState<string[]>(
    () => initialSnapshot?.projects.map((p) => p.id) ?? []
  );
  const [view, setView] = useState<"feed" | "ranks">(initialView);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftTarget, setGiftTarget] = useState<string | null>(null);
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [gateOpen, setGateOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(initialFocusId ?? null);
  // Escape hatch: if the first snapshot never lands, offer a retry instead
  // of spinning forever.
  const [slowLoad, setSlowLoad] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlowLoad(true), 12_000);
    return () => clearTimeout(t);
  }, []);

  const clientIdRef = useRef("");

  // Compute-factory-owned board state; derived output (ticker rows, banners,
  // chart ticks) commits here — one callback per folded batch, not per event.
  // With an SSR snapshot the FIRST render already holds a real board (the
  // main-thread registry bootstrap seeds state synchronously; the worker
  // replaces it the moment it adopts).
  const boardRef = useRef<RankedProject[]>([]);
  const engine = useBoardEngine((out) => {
    boardRef.current = out.board;
    for (const b of out.banners) fxRef.current?.banner(b.text);
    for (const id of out.chartTicks) tickChart(id);
    // Ticker copy left the worker fully composed — hand finished rows to the
    // layout store; no event refolding happens on this thread.
    if (out.ticker.length) primeTickerEntries(out.ticker as TickerEntry[]);
  }, initialSnapshot?.projects);
  const board = engine.board;
  boardRef.current = board;

  // While an App lives (any feed route), IT owns the tickers through the
  // factory; SiteTickers' private SSE/replay/fold pipeline stays suspended.
  // Unmounting the last App resumes it for static pages. One stream and one
  // text-builder per tab, always — and the fold fallback keeps rows flowing
  // even when workers are blocked entirely.
  useEffect(() => {
    suspendPrivateTicker(true);
    return () => suspendPrivateTicker(false);
  }, []);

  // Worker-side history seed for the activity surfaces (silent rows, deduped
  // by the id-ring against every future live emission). Fetch fires once;
  // dropping it silently is safe — tickers just start emptier.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(BASE_PATH + "/api/events?since=0&tail=1", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { events?: LiveEvent[] };
        if (!cancelled && data.events?.length) engine.postReplay(data.events);
      } catch {
        /* offline */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [engine.postReplay]);

  // ?ref= source domain captured once, persisted, attached to pumps (traffic stats only).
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

  // First-load legal gate: shows only when neither accepted nor declined.
  // Declined users proceed straight into read-only mode — action surfaces
  // hide themselves via useTermsDeclined().
  useEffect(() => {
    setGateOpen(!termsAccepted() && !termsDeclined());
    const onAccepted = () => setGateOpen(false);
    const onDeclined = () => setGateOpen(false);
    window.addEventListener("outchoke-terms-accepted", onAccepted);
    window.addEventListener("outchoke-terms-declined", onDeclined);
    return () => {
      window.removeEventListener("outchoke-terms-accepted", onAccepted);
      window.removeEventListener("outchoke-terms-declined", onDeclined);
    };
  }, []);

  // Client-side SEO sync: title/description/OG/Twitter update as the user
  // scrolls, matching the SSR metadata of /p/{id}. Deliberately does NOT
  // touch link[rel="canonical"] — canonical belongs to the server render;
  // rewriting it mid-session risks a crawler catching a half-scrolled
  // feed state and canonicaizing it as if it were its own page.
  useEffect(() => {
    const setMeta = (sel: string, attr: string, value: string) => {
      // Next hoists metadata into <body> after hydration — query the
      // whole document, not document.head.
      const el = document.querySelector(sel);
      if (el) el.setAttribute(attr, value);
    };
    const base = window.location.origin + BASE_PATH;
    const p = activeId ? boardRef.current.find((x) => x.id === activeId) : null;

    if (view === "ranks") {
      document.title = "THE RANKS — every site ranked by pump totals · OUTCHOKE.LOL";
      setMeta('meta[name="description"]', "content", "the live leaderboard for anything with a url: who's #1, who's dethroning the house. ranked by what people chose to spend.");
      setMeta('meta[property="og:url"]', "content", `${base}/ranks`);
      setMeta('meta[property="og:title"]', "content", "THE RANKS · OUTCHOKE.LOL");
      setMeta('meta[property="og:image"]', "content", `${base}/ranks/opengraph-image`);
      return;
    }

    if (p) {
      const pwrVal = toPower(p.usdCents).toLocaleString("en-US");
      const desc = `${p.name} (${p.domain}) is #${p.rank} on the internet's scoreboard with ${pwrVal} power pumped. watch the numbers move.`;
      document.title = `${p.name} — #${p.rank} on OUTCHOKE.LOL`;
      setMeta('meta[name="description"]', "content", desc);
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
    const target = `${BASE_PATH}/p/${activeId}`;
    if (window.location.pathname !== target) {
      window.history.replaceState(null, "", target);
    }
  }, [activeId, view]);

  // Vote-flow tracking: a ?voted=id link scrolls the
  // feed straight to the project they just pumped — nobody gets lost.
  useEffect(() => {
    try {
      const voted = new URLSearchParams(window.location.search).get("voted");
      if (voted && /^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]{0,61})+$/i.test(voted)) {
        setFocusId(voted);
        setView("feed");
        window.history.replaceState({}, "", BASE_PATH);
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
        window.history.replaceState({}, "", BASE_PATH);
      }
    } catch {
      /* private mode */
    }
  }, []);

  // Main thread does FX + sound ONLY — the board fold (totals, re-rank,
  // engagements, ticker text, stats) runs in the compute-factory worker and
  // comes back as one batched commit. Nothing heavy runs on the UI thread.
  // Callback deps pin to mount-stable fns — deping on the whole engine
  // object would defeat ProjectSlide's memo.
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
    [engine.pushEvents]
  );

  const live = useLive(handleEvent, initialSnapshot);
  clientIdRef.current = live.clientId;

  // Adopt snapshots (initial load + resyncs) — straight into the factory.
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
    if (!feedIds.length) return board;
    const knownSet = new Set(feedIds);
    const byId = new Map(board.map((p) => [p.id, p]));
    const known: RankedProject[] = [];
    for (const id of feedIds) {
      const p = byId.get(id);
      if (p) known.push(p);
    }
    const fresh = board.filter((p) => !knownSet.has(p.id));
    return [...known, ...fresh];
  }, [board, feedIds]);

  const activeProject = useMemo(
    () => board.find((p) => p.id === activeId) ?? null,
    [board, activeId]
  );

  // Precache warm-ahead: slides BELOW the active one pull logos off the
  // critical path — cold CDN misses proxy upstream for seconds; a warmed
  // browser cache makes the next swipe feel instant.
  useEffect(() => {
    if (!activeId || !feedProjects.length) return;
    const idx = feedProjects.findIndex((p) => p.id === activeId);
    for (const offset of [1, 2]) {
      const next = feedProjects[idx + offset];
      if (next?.id) {
        const img = new Image();
        img.src = `${BASE_PATH}/api/logo/${next.id}`;
      }
    }
  }, [activeId, feedProjects]);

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
    [engine.pushEvents]
  );

  const handlePump = useCallback((p: RankedProject) => {
    if (termsDeclined()) return; // read-only mode
    setGiftTarget(p.id);
    setGiftOpen(true);
  }, []);

  // Double-tap hearts / choke-button sparks are pure FX — chokes only land
  // through the captcha'd /api/choke flow.
  const handleSpark = useCallback((p: RankedProject, x: number, y: number, doubleTap: boolean) => {
    if (doubleTap) {
      fxRef.current?.burstAt(x, y, ["heart", "heart", "fire"], 7, 30);
      buzz(20);
    } else {
      fxRef.current?.burstAt(x, y, ["choke"], 2, 22);
    }
  }, []);

  if (live.snapshot === null) {
    return (
      <main className={cn("flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center")}>
        <Hand className="floaty size-14 text-primary" aria-hidden />
        <p className="animate-pulse text-sm font-black uppercase tracking-widest text-muted-foreground">
          loading the arena…
        </p>
        {slowLoad && (
          <>
            <p className="mt-2 max-w-xs text-xs text-muted-foreground">
              the wave is unreachable. check your connection — or the server is napping.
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

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden">
      {/* TikTok chrome: layout-level SiteTickers owns the running text; this
          overlay hosts the nav rail toggles that hug its left edge. */}
      <div className="fixed inset-x-0 top-0 z-[120]">
        <div className="h-7" aria-hidden />
      </div>

      <StageChrome
        stats={engine.stats ?? undefined}
        onSubmitted={() => setSnapshotVersion((v) => v + 1)}
      />

      {/* Home = TikTok vertical snap feed (/) · Ranks = fixed no-scroll page (/ranks). */}
      <div className="min-h-0 flex-1">
        {view === "feed" ? (
          <Feed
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
          <div className="h-full lg:pl-60">
            <div className="mx-auto h-full w-full max-w-5xl px-4 pb-3 pt-20 sm:px-6">
              <Leaderboard projects={board} onPump={handlePump} />
            </div>
          </div>
        )}
      </div>

      {view === "feed" && activeProject && (
        <StageActionBar
          project={activeProject}
          onPump={handlePump}
          onSpark={handleSpark}
          onEngage={handleEngage}
        />
      )}

      <PumpSheet
        project={giftProject ?? activeProject}
        clientId={live.clientId}
        open={giftOpen}
        onOpenChange={(o) => {
          setGiftOpen(o);
          if (!o) setGiftTarget(null);
        }}
      />

      <EffectsLayer ref={fxRef} />

      {gateOpen && <TermsGate />}
    </main>
  );
}
