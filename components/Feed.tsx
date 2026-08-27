"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Hand, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectSlide } from "@/components/ProjectSlide";
import { warmCandles } from "@/components/Candles";
import { LegalNote } from "@/components/LegalNote";
import type { RankedProject } from "@/lib/types";

interface FeedProps {
  projects: RankedProject[];
  activeId: string | null;
  focusId?: string | null;
  onActiveChange: (id: string | null) => void;
  onPump: (p: RankedProject) => void;
  onSpark: (p: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
  onSubmit: () => void;
}

/**
 * TikTok-style vertical feed: full-viewport snap slides + a submit CTA at
 * the end. The centered slide is derived from scroll position — an
 * IntersectionObserver initially reported 0.00 for every slide (layout
 * timing with content-visibility), so the gift bar + chart targeting died
 * on load. Off-screen slides skip rendering entirely (content-visibility)
 * — the board can hit ~96 slides and scroll stays smooth.
 */
export function Feed({
  projects, activeId, focusId, onActiveChange, onPump, onSpark, onEngage, onSubmit }: FeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const didInitScroll = useRef(false);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  // Last slide index whose neighbors already got their OHLCV precache warm.
  const warmedIdxRef = useRef(-1);
  // Shared "the user is driving now" flag — releases the top-pinner and is
  // set by the first wheel/touch/key event (including the pager below).
  const userTouchedRef = useRef(false);
  // Imperative paging handle for the glass rail's arrow buttons — same
  // committed-index path as wheel/keys, so one click = exactly one slide.
  const pagerRef = useRef<(dir: 1 | -1) => void>(null);

  // First paint lands on slide 0 (#1 project). Without this, scroll
  // anchoring + content-visibility estimation can park the feed at a random
  // slide (or the submit CTA) on load.
  useEffect(() => {
    if (projects.length === 0) return; // slides not here yet — keep waiting, don't latch
    if (didInitScroll.current) return;
    if (focusId) { didInitScroll.current = true; return; } // focus jump owns placement
    didInitScroll.current = true;
    const root = containerRef.current;
    if (!root) return;
    const goTop = () => {
      const prevSnap = root.style.scrollSnapType;
      root.style.scrollSnapType = "none";
      root.scrollTo({ top: 0, behavior: "auto" });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.style.scrollSnapType = prevSnap;
        })
      );
      const first = root.querySelector<HTMLElement>("[data-slide-id]");
      if (first) onActiveChange(first.getAttribute("data-slide-id"));
    };
    goTop();
    // Chrome asynchronously restores scroll-container positions after load —
    // sometimes seconds late in dev. Keep re-pinning to slide #1 on every
    // foreign scroll until the user genuinely interacts (wheel/touch/key);
    // their intent always wins after that.
    const onTouch = () => {
      userTouchedRef.current = true;
    };
    root.addEventListener("touchstart", onTouch, { passive: true, once: true });
    window.addEventListener("keydown", onTouch, { once: true });
    const onForeignScroll = () => {
      if (!userTouchedRef.current && root.scrollTop !== 0) goTop();
    };
    root.addEventListener("scroll", onForeignScroll, { passive: true });
    const watchdog = setInterval(() => {
      if (userTouchedRef.current) {
        root.removeEventListener("scroll", onForeignScroll);
        clearInterval(watchdog);
        return;
      }
      if (root.scrollTop !== 0) goTop();
    }, 300);
  }, [projects.length, onActiveChange, focusId]);

  // TikTok UX: wheel / keys page the feed one project at a time; touch keeps
  // native snap physics.
  //
  // Gesture state machine — one flick = one page, no matter how hard,
  // while free-spinning wheels and continuous scrolls keep paging:
  //   • wheel events group into GESTURES: a ≥150ms event-gap starts a new one
  //   • the first page of a gesture fires once |deltaY| crosses PAGE_DELTA —
  //     sub-threshold events ACCUMULATE toward it, so a gentle trackpad swipe
  //     still pages once it has travelled far enough (accumulation ends at
  //     the first page, so momentum tails can't accumulate-jump)
  //   • a flick's momentum tail DECAYS below that peak, so the tail rule
  //     "re-page only at ≥80% of the gesture peak" swallows it whole — this
  //     is what killed the double-jump (the old fixed cooldown expired
  //     mid-tail and fired a second page)
  //   • steady input (free-spin wheel, firm continuous trackpad) holds its
  //     delta near the peak and re-pages on the cadence: 400ms while the
  //     gesture is young (outlasts flick momentum), 260ms once the gesture
  //     itself is 600ms+ old — motor-driven input, by then any passive tail
  //     has decayed well below the peak ratio — scrolling never dead-ends
  //   • paging targets a committed slide index, never a mid-tween
  //     Math.round of scrollTop (which could round two slides forward);
  //     the index resyncs on native (touch) scrolling
  //
  // The page animation is a cancellable rAF tween, NOT behavior:"smooth" —
  // native smooth scrolling runs on the main thread and stutters whenever
  // React commits (live board updates), which made paging feel laggy. A
  // short deterministic tween keeps every flick responsive.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const GESTURE_GAP_MS = 150;  // event silence that separates two gestures
    const REPAGE_MS = 400;       // cadence early in a gesture — outlasts flick momentum
    const REPAGE_FAST_MS = 260;  // sustained-input cadence (gesture already 600ms+ old)
    const SUSTAINED_MS = 600;    // gesture age that marks continuous input
    const PEAK_RATIO = 0.8;     // re-page needs ≥80% of the gesture's peak delta
    const PAGE_DELTA = 50;
    const TWEEN_MS = 180;
    let lastEventAt = 0;
    let inGesture = false;
    let lastPageAt = 0;
    let gesturePageAt = 0;
    let gestureStartAt = 0;
    let gesturePeak = 0;
    let gestureAcc = 0;
    let pagedInGesture = false;
    let committedIndex = 0;
    let snapTimer: ReturnType<typeof setTimeout> | null = null;
    let tweenRaf = 0;
    let tweenCancel = 0;

    const slideCount = () => root.querySelectorAll("[data-slide-id]").length;

    const stopTween = () => {
      if (tweenRaf) cancelAnimationFrame(tweenRaf);
      tweenRaf = 0;
      tweenCancel += 1;
    };

    const go = (dir: 1 | -1) => {
      const last = slideCount() - 1;
      const next = Math.min(Math.max(committedIndex + dir, 0), last);
      if (next === committedIndex && root.scrollTop === next * root.clientHeight) {
        lastPageAt = performance.now();
        return;
      }
      committedIndex = next;
      lastPageAt = performance.now();
      root.style.scrollSnapType = "none";
      stopTween();

      const from = root.scrollTop;
      const to = next * root.clientHeight;
      if (from === to) {
        if (snapTimer) clearTimeout(snapTimer);
        snapTimer = setTimeout(() => {
          root.style.scrollSnapType = "";
        }, 120);
        return;
      }
      const t0 = performance.now();
      const token = tweenCancel;
      const step = (t: number) => {
        if (token !== tweenCancel) return; // superseded by a newer gesture
        const p = Math.min(1, (t - t0) / TWEEN_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        root.scrollTop = from + (to - from) * eased;
        if (p < 1) tweenRaf = requestAnimationFrame(step);
        else {
          tweenRaf = 0;
          root.scrollTop = to;
        }
      };
      tweenRaf = requestAnimationFrame(step);

      if (snapTimer) clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        root.style.scrollSnapType = "";
        if (!tweenRaf) root.scrollTop = next * root.clientHeight; // settle exact
      }, TWEEN_MS + 90);
    };
    pagerRef.current = go;

    // Native (touch) scrolling bypasses go() — keep the committed index
    // honest so the next wheel gesture pages from where the user actually is.
    const resync = () => {
      if (tweenRaf) return;
      committedIndex = Math.round(root.scrollTop / root.clientHeight);
    };
    root.addEventListener("scroll", resync, { passive: true });

    const onWheel = (e: WheelEvent) => {
      // Wheel inside a chart belongs to the chart (zoom/pan) — never page
      // the feed from it.
      if ((e.target as HTMLElement | null)?.closest?.(".chart-fs")) return;
      userTouchedRef.current = true;
      e.preventDefault();
      const now = performance.now();
      const gap = now - lastEventAt;
      const firstOfGesture = gap > GESTURE_GAP_MS;
      lastEventAt = now;
      if (firstOfGesture) {
        inGesture = true;
        gesturePeak = 0;
        gestureAcc = 0;
        pagedInGesture = false;
        gestureStartAt = now;
      }
      const delta = Math.abs(e.deltaY);
      if (delta > gesturePeak) gesturePeak = delta;

      if (inGesture && !firstOfGesture && pagedInGesture) {
        // momentum tails decay below the gesture peak and never re-page;
        // steady input holds ~peak and re-pages on the cadence — short
        // cadence only once the gesture is old enough that no passive
        // tail can still sit at ≥80% of its own peak
        const cadence = now - gestureStartAt >= SUSTAINED_MS ? REPAGE_FAST_MS : REPAGE_MS;
        if (now - gesturePageAt < cadence || delta < gesturePeak * PEAK_RATIO) return;
      } else if (delta < PAGE_DELTA) {
        // gentle trackpad swipes emit sub-threshold deltas per event —
        // accumulate toward the first page of the gesture; after that
        // first page this branch is dead, so tails can't pile up deltas
        gestureAcc += delta;
        if (gestureAcc < PAGE_DELTA) return;
      }
      gestureAcc = 0;
      pagedInGesture = true;
      gesturePageAt = now;
      go(e.deltaY > 0 ? 1 : -1);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "PageDown" && e.key !== "PageUp") return;
      userTouchedRef.current = true;
      e.preventDefault();
      if (performance.now() - lastPageAt < 120) return; // key repeat guard
      go(e.key === "ArrowDown" || e.key === "PageDown" ? 1 : -1);
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      pagerRef.current = null;
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("scroll", resync);
      window.removeEventListener("keydown", onKey);
      if (snapTimer) clearTimeout(snapTimer);
      stopTween();
      root.style.scrollSnapType = "";
    };
  }, []);

  // Returning voter lands on the project they just pumped. Index math +
  // scrollTo — scrollIntoView misplaces the offset with content-visibility
  // estimation, so we compute the exact snap position instead.
  useEffect(() => {
    if (!focusId) return;
    const root = containerRef.current;
    if (!root) return;
    const jump = () => {
      const slides = [...root.querySelectorAll<HTMLElement>("[data-slide-id]")];
      if (!slides.length || !root.clientHeight) return false;
      const idx = slides.findIndex((s) => s.getAttribute("data-slide-id") === focusId);
      if (idx === -1) return false;
      const target = idx * root.clientHeight;
      // Snap + scroll-anchoring fight programmatic scrolls while
      // content-visibility renders slides mid-flight — disable, wait one
      // painted frame (so clientHeight/slide geometry are real, not
      // estimated), jump, re-enable, then FORCE the exact position back:
      // re-enabling mandatory snap over unsettled CV layout can fling the
      // container to a far snap point (observed: deep link landed on the
      // submit CTA).
      const prevSnap = root.style.scrollSnapType;
      root.style.scrollSnapType = "none";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.scrollTo({ top: target, behavior: "auto" });
          requestAnimationFrame(() => {
            root.style.scrollSnapType = prevSnap;
            // repair pass: if native re-snap dragged us off-target, pin exact
            if (Math.abs(root.scrollTop - target) > root.clientHeight / 2) {
              root.style.scrollSnapType = "none";
              root.scrollTop = target;
              requestAnimationFrame(() => {
                root.style.scrollSnapType = prevSnap;
              });
            }
          });
        })
      );
      onActiveChange(focusId);
      return true;
    };
    if (jump()) return;
    // slides not mounted yet (snapshot still loading) — retry on next tick
    const t = setTimeout(() => {
      if (!jump()) {
        const t2 = setTimeout(jump, 400);
        timers.current.add(t2);
      }
    }, 150);
    timers.current.add(t);
  }, [focusId, projects.length, onActiveChange]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let raf = 0;
    let lastReported: string | null = activeId;

    // Slides are uniform 100dvh blocks (plus the full-height submit CTA), so
    // the centered slide is pure scroll math — no per-frame layout reads, no
    // getBoundingClientRect sweep across ~96 slides. Same index formula the
    // pager's resync already trusts.
    const compute = () => {
      raf = 0;
      const max = root.scrollHeight - root.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, root.scrollTop / max)) : 0;
      progressTrackRef.current?.style.setProperty("--p", p.toFixed(4));
      const idx = Math.round(root.scrollTop / root.clientHeight);
      const list = projectsRef.current;
      const best = list[Math.min(Math.max(idx, 0), list.length - 1)]?.id ?? null;
      if (best !== lastReported) {
        lastReported = best;
        if (best) onActiveChange(best);
      }
      // Warm neighbor OHLCV series (ppc/15m — the identity every embedded
      // chart boots with) so landing on a slide paints candles from the
      // precache instead of awaiting the network. Distinct-index guard —
      // rAF fires every frame, but only a NEW center slide re-warms.
      if (idx !== warmedIdxRef.current) {
        warmedIdxRef.current = idx;
        for (const n of [idx + 1, idx - 1]) {
          const neighbor = list[n];
          if (neighbor) warmCandles(neighbor.id);
        }
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(compute);
    };

    root.addEventListener("scroll", schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    // initial + after layout settles (dvh/font shifts on mobile)
    schedule();
    const settle = setTimeout(schedule, 300);

    return () => {
      root.removeEventListener("scroll", schedule);
      ro.disconnect();
      clearTimeout(settle);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [onActiveChange]); // projects via ref — identity changes per fold batch

  // Clear any pending focus retries on unmount.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const t of pending) clearTimeout(t);
      pending.clear();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-[100dvh] snap-y snap-mandatory overflow-y-auto overscroll-contain no-scrollbar [overflow-anchor:none]"
    >
      {projects.map((p) => (
        <div
          key={p.id}
          data-slide-id={p.id}
          className="[content-visibility:auto] [contain-intrinsic-size:auto_100dvh]"
        >
          <ProjectSlide project={p} active={activeId === p.id} onPump={onPump} onSpark={onSpark} onEngage={onEngage} />
        </div>
      ))}

      {/* lg: pl clears the fixed StageSidebar rail so the block centers in
          the VISIBLE area, not the raw viewport (rail overlays the feed). */}
      <section className="flex h-[100dvh] snap-start snap-always flex-col items-center justify-center gap-4 px-6 pb-32 text-center lg:pl-[calc(15rem+1.5rem)]">
        <Hand aria-hidden className="size-16 text-primary sm:size-24" />
        <h2 className="text-3xl font-black uppercase tracking-tighter sm:text-4xl">
          your site not on the board?
        </h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          the wave is undefeated. submit your project. let the board judge.
        </p>
        <Button onClick={onSubmit} size="lg" className="rounded-full px-8 font-black uppercase">
          <Plus className="size-5" /> submit your site
        </Button>
        <LegalNote className="mt-6 max-w-sm" />
      </section>

      {/* liquid-glass scroll-progress rail — every viewport, always on.
          Thumb rides --p (0..1) set from the rAF scroll loop; fixed works
          here because this sits outside the content-visibility wrappers. */}
      <div
        className="glass-hint pointer-events-none fixed right-1 top-1/2 z-[105] flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-full border border-white/15 px-1 py-1.5 sm:right-3 sm:gap-1 sm:px-1.5 sm:py-3"
      >
        <button
          onClick={() => pagerRef.current?.(-1)}
          aria-label="previous project"
          className="pointer-events-auto flex size-7 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-white/10 hover:text-foreground active:scale-90 sm:size-8"
        >
          <ChevronUp className="size-4 sm:size-4.5" aria-hidden />
        </button>
        <div aria-hidden ref={progressTrackRef} className="relative h-16 w-[3px] rounded-full bg-white/15 sm:h-36">
          <div
            className="absolute left-1/2 h-7 w-[5px] -translate-x-1/2 rounded-full bg-primary shadow-[0_0_12px_color-mix(in_oklab,var(--primary)_65%,transparent)]"
            style={{ top: "calc(var(--p, 0) * (100% - 1.75rem))" }}
          />
        </div>
        <button
          onClick={() => pagerRef.current?.(1)}
          aria-label="next project"
          className="pointer-events-auto flex size-7 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-white/10 hover:text-foreground active:scale-90 sm:size-8"
        >
          <ChevronDown className="size-4 sm:size-4.5" aria-hidden />
        </button>
        {projects.length > 0 && (
          <span className="text-[8px] font-bold leading-none tabular-nums text-foreground/60 sm:text-[9px]">
            {Math.min(Math.max(projects.findIndex((p) => p.id === activeId) + 1, 1), projects.length)}
            /
            {projects.length}
          </span>
        )}
      </div>
    </div>
  );
}
