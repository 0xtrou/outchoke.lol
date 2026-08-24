"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TopBar } from "@/components/TopBar";
import { Feed } from "@/components/Feed";
import { Leaderboard } from "@/components/Leaderboard";
import { ActivityTicker, type TickerEntry } from "@/components/ActivityTicker";
import { GiftBar } from "@/components/GiftBar";
import { EffectsLayer, type EffectsHandle } from "@/components/EffectsLayer";
import { TermsGate, termsAccepted } from "@/components/TermsGate";
import { Ticker } from "@/components/Ticker";
import { SearchBox } from "@/components/SearchBox";
import { useLive } from "@/hooks/useLive";
import { TIERS } from "@/lib/tiers";
import { blip, buzz } from "@/lib/sfx";
import { tickChart } from "@/lib/chartTick";
import type { LiveEvent, RankedProject } from "@/lib/types";

// Rarely-opened modal — keep its module (form, inputs, dialog) out of the
// initial chunk. Loads on first open.
const SubmitModal = dynamic(
  () => import("@/components/SubmitModal").then((m) => m.SubmitModal),
  { ssr: false }
);

function resort(projects: RankedProject[]): RankedProject[] {
  const sorted = [...projects].sort(
    (a, b) => b.usdCents - a.usdCents || a.createdAt - b.createdAt
  );
  // Identity-preserving re-rank: rows whose rank didn't change keep their
  // object identity so memoized slides / leaderboard rows skip re-rendering
  // when relative order didn't move.
  let same = true;
  const out = new Array<RankedProject>(sorted.length);
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (p.rank === i + 1) out[i] = p;
    else {
      same = false;
      out[i] = { ...p, rank: i + 1 };
    }
  }
  return same ? projects : out;
}

export function App({
  initialView = "feed",
  initialFocusId,
}: {
  initialView?: "feed" | "ranks";
  initialFocusId?: string;
}) {
  const router = useRouter();
  const fxRef = useRef<EffectsHandle>(null);
  const [board, setBoard] = useState<RankedProject[]>([]);
  const [feedIds, setFeedIds] = useState<string[]>([]);
  const [view, setView] = useState<"feed" | "ranks">(initialView);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftTarget, setGiftTarget] = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [ticker, setTicker] = useState<TickerEntry[]>([]);
  const [demo, setDemo] = useState(false);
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
  const boardRef = useRef<RankedProject[]>([]);
  boardRef.current = board;

  const pushTicker = useCallback((entry: TickerEntry) => {
    setTicker((prev) => [entry, ...prev].slice(0, 12));
  }, []);

  // Affiliate: ?ref=project domain captured once, persisted, attached to checkouts.
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref && /^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]{0,61})+$/i.test(ref)) {
        localStorage.setItem("outdoor-ref", ref.toLowerCase());
      }
    } catch {
      /* private mode */
    }
  }, []);

  // First-load legal gate.
  useEffect(() => {
    setGateOpen(!termsAccepted());
    const onAccepted = () => setGateOpen(false);
    window.addEventListener("outdoor-terms-accepted", onAccepted);
    return () => window.removeEventListener("outdoor-terms-accepted", onAccepted);
  }, []);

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
    const p = activeId ? board.find((x) => x.id === activeId) : null;

    if (view === "ranks") {
      document.title = "THE RANKS — every .lol site ranked by USD voted · OUTDOOR.LOL";
      setMeta('meta[name="description"]', "content", "the live .lol leaderboard: who's #1, who's dethroning the house. ranked by real dollars.");
      setMeta('link[rel="canonical"]', "href", `${base}/ranks`);
      setMeta('meta[property="og:url"]', "content", `${base}/ranks`);
      setMeta('meta[property="og:title"]', "content", "THE RANKS · OUTDOOR.LOL");
      setMeta('meta[property="og:image"]', "content", `${base}/ranks/opengraph-image`);
      return;
    }

    if (p) {
      const usd = (p.usdCents / 100).toLocaleString("en-US");
      const desc = `${p.name} (${p.domain}) is #${p.rank} on the .lol leaderboard with $${usd} voted. watch the pump live.`;
      document.title = `${p.emoji} ${p.name} — #${p.rank} · $${usd} voted`;
      setMeta('meta[name="description"]', "content", desc);
      setMeta('link[rel="canonical"]', "href", `${base}/p/${p.id}`);
      setMeta('meta[property="og:url"]', "content", `${base}/p/${p.id}`);
      setMeta('meta[property="og:title"]', "content", `${p.name} — #${p.rank} on OUTDOOR.LOL`);
      setMeta('meta[property="og:description"]', "content", desc);
      setMeta('meta[property="og:image"]', "content", `${base}/product/${p.id}/details/opengraph-image`);
      setMeta('meta[name="twitter:title"]', "content", `${p.name} — #${p.rank} on OUTDOOR.LOL`);
      setMeta('meta[name="twitter:description"]', "content", desc);
      setMeta('meta[name="twitter:image"]', "content", `${base}/product/${p.id}/details/opengraph-image`);
    }
  }, [activeId, view, board]);

  // TikTok-style URL sync: the active slide owns the address bar
  // (replaceState — scrolling must not spam browser history).
  useEffect(() => {
    if (view !== "feed" || !activeId) return;
    const target = `/p/${activeId}`;
    if (window.location.pathname !== target) {
      window.history.replaceState(null, "", target);
    }
  }, [activeId, view]);

  // View tracking: each slide activation counts one view per project per
  // session (impressions), fire-and-forget.
  const viewedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!activeId || viewedRef.current.has(activeId)) return;
    viewedRef.current.add(activeId);
    fetch("/api/metric", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: activeId, kind: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, [activeId]);

  // Vote-flow tracking: returning from /success with ?voted=id scrolls the
  // feed straight to the project they just pumped — nobody gets lost.
  useEffect(() => {
    try {
      const voted = new URLSearchParams(window.location.search).get("voted");
      if (voted && /^[a-z0-9][a-z0-9-]{0,61}(\.[a-z0-9][a-z0-9-]{0,61})+$/i.test(voted)) {
        setFocusId(voted);
        setView("feed");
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

  // Note: event-id dedupe happens in useLive (SSE reconnects and polling can
  // overlap); this handler only mutates state and fires effects. Chart ticks
  // are scoped per project so only the affected slide's chart refetches.
  const handleEvent = useCallback(
    (e: LiveEvent) => {
      switch (e.type) {
        case "vote": {
          const tier = TIERS.find((t) => t.key === e.tier);
          setBoard((prev) =>
            resort(
              prev.map((p) =>
                p.id === e.projectId
                  ? {
                      ...p,
                      usdCents: p.usdCents + (e.amountCents ?? 0),
                      votes: p.votes + 1,
                      engagements: (p.engagements ?? 0) + 1,
                    }
                  : p
              )
            )
          );
          const target = boardRef.current.find((p) => p.id === e.projectId);
          fxRef.current?.gift(e.tier ?? "spice");
          pushTicker({
            id: e.id,
            text: `${tier?.emoji ?? "💸"} ${e.name ?? "anon"} dropped ${tier?.label ?? "VOTE"} $${(
              (e.amountCents ?? 0) / 100
            ).toLocaleString()} on ${target?.name ?? "the wave"}`,
            hot: (e.amountCents ?? 0) >= 2500,
            projectId: e.projectId,
          });
          if (e.forClient && e.forClient === clientIdRef.current) {
            blip([523, 784], 0.3, 0.07);
            buzz([40, 60, 120]);
          }
          tickChart(e.projectId);
          tickChart("system"); // OUTDOOR INDEX ticks on any project's move
          break;
        }
        case "clicks": {
          setBoard((prev) =>
            prev.map((p) =>
              p.id === e.projectId
                ? { ...p, clicks: p.clicks + (e.n ?? 1), engagements: (p.engagements ?? 0) + (e.n ?? 1) }
                : p
              )
          );
          const n = e.n ?? 1;
          pushTicker({
            id: e.id,
            text: `🫳 ${n} ${n === 1 ? "choke" : "chokes"} on ${
              boardRef.current.find((p) => p.id === e.projectId)?.name ?? "it"
            }`,
            projectId: e.projectId,
          });
          tickChart(e.projectId);
          tickChart("system"); // OUTDOOR INDEX ticks on any project's move
          break;
        }
        case "metric": {
          // views / link clicks / pump opens echo — engagement moves live
          setBoard((prev) =>
            prev.map((p) =>
              p.id === e.projectId
                ? {
                    ...p,
                    views: (p.views ?? 0) + (e.metricKind === "view" ? (e.n ?? 1) : 0),
                    engagements: (p.engagements ?? 0) + (e.n ?? 1),
                  }
                : p
            )
          );
          break;
        }
        case "overtake": {
          const p = boardRef.current.find((x) => x.id === e.projectId);
          if (p) fxRef.current?.banner(`📈 ${p.name} → #${e.to}. it's happening.`);
          break;
        }
        case "submit": {
          // New project joined — resync the board shortly.
          setTimeout(() => setSnapshotVersion((v) => v + 1), 1200);
          break;
        }
        default:
          break;
      }
    },
    [pushTicker]
  );

  const live = useLive(handleEvent);
  clientIdRef.current = live.clientId;

  // Adopt snapshots (initial load + resyncs).
  useEffect(() => {
    if (!live.snapshot) return;
    setBoard(live.snapshot.projects);
    setFeedIds(live.snapshot.projects.map((p) => p.id));
    setDemo(live.snapshot.demo || live.snapshot.demoPay);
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
  const handleEngage = useCallback((projectId: string, delta = 1) => {
    setBoard((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, engagements: (p.engagements ?? 0) + delta } : p
      )
    );
  }, []);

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
      fxRef.current?.burstAt(x, y, ["🫳"], 2, 22);
    }
  }, []);

  if (live.snapshot === null) {
    return (
      <main className="flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="floaty text-7xl" aria-hidden>
          ⛰️
        </div>
        <p className="animate-pulse text-sm font-black uppercase tracking-widest text-muted-foreground">
          loading the outdoors…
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

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden">
      <TopBar
        viewers={live.viewers}
        connected={live.connected}
        view={view}
        stats={boardStats}
        onViewChange={(v) => {
          // Real URLs: / and /ranks are separate, indexable pages.
          router.push(v === "feed" ? "/" : "/ranks");
        }}
        onSubmit={() => setSubmitOpen(true)}
        demo={demo}
      />

      <Ticker board={board} activity={ticker} />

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
            onSubmit={() => setSubmitOpen(true)}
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

      <SubmitModal
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        onSubmitted={() => setSnapshotVersion((v) => v + 1)}
      />

      <EffectsLayer ref={fxRef} />

      <SearchBox />

      {gateOpen && <TermsGate />}
    </main>
  );
}
