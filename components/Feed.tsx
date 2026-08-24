"use client";

import { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectSlide } from "@/components/ProjectSlide";
import type { RankedProject } from "@/lib/types";

interface FeedProps {
  projects: RankedProject[];
  activeId: string | null;
  focusId?: string | null;
  onActiveChange: (id: string | null) => void;
  onPump: (p: RankedProject) => void;
  onSpark: (p: RankedProject, x: number, y: number, doubleTap: boolean) => void;
  onEngage: (projectId: string, delta?: number) => void;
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
export function Feed({ projects, activeId, focusId, onActiveChange, onPump, onSpark, onEngage, onSubmit }: FeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const didInitScroll = useRef(false);
  // Shared "the user is driving now" flag — releases the top-pinner and is
  // set by the first wheel/touch/key event (including the pager below).
  const userTouchedRef = useRef(false);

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

  // TikTok UX: one wheel gesture / arrow key = exactly ONE project. Native
  // wheel scrolling is replaced with discrete smooth paging; touch keeps
  // native snap physics (it already feels right).
  //
  // Trackpads emit a decaying momentum tail after the gesture — a fixed
  // unlock timer let that tail accumulate and skip an extra slide. The lock
  // now releases only when BOTH the wheel has been quiet AND the scroll has
  // settled, and the accumulator resets between gestures / on direction
  // changes.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let acc = 0;
    let lock = false;
    let prevWheelAt = 0;
    let lastWheelAt = 0;
    let lastScrollAt = 0;
    let poll: ReturnType<typeof setInterval> | null = null;

    const slideCount = () => root.querySelectorAll("[data-slide-id]").length;
    const current = () => Math.round(root.scrollTop / root.clientHeight);

    const onScroll = () => {
      lastScrollAt = Date.now();
    };

    const stopPoll = () => {
      if (poll) {
        clearInterval(poll);
        poll = null;
      }
    };

    const tryUnlock = () => {
      if (!lock) return;
      const now = Date.now();
      // Fast unlock — a strong, clearly-separated flick during the animation
      // bypasses the lock entirely (see onWheel), so this only needs to be
      // quick enough to not feel sluggish for normal gestures.
      if (now - lastWheelAt > 180 && now - lastScrollAt > 130) {
        lock = false;
        acc = 0;
        root.style.scrollSnapType = "";
        stopPoll();
      }
    };

    const go = (dir: 1 | -1) => {
      const last = slideCount() - 1;
      const next = Math.min(Math.max(current() + dir, 0), last);
      lock = true;
      acc = 0;
      lastScrollAt = Date.now();
      root.style.scrollSnapType = "none";
      root.scrollTo({ top: next * root.clientHeight, behavior: "smooth" });
      if (!poll) poll = setInterval(tryUnlock, 60);
    };

    const onWheel = (e: WheelEvent) => {
      // Wheel inside a chart belongs to the chart (zoom/pan) — never page
      // the feed from it.
      if ((e.target as HTMLElement | null)?.closest?.(".chart-fs")) return;
      userTouchedRef.current = true;
      const now = Date.now();
      const gap = now - prevWheelAt;
      const strong = Math.abs(e.deltaY) >= 90; // fresh flicks start big
      // a gap between wheel events = a new gesture; stale accumulation and
      // reversed direction both reset so one flick can only ever page once.
      if (gap > 220 || (acc !== 0 && Math.sign(e.deltaY) !== Math.sign(acc))) {
        acc = 0;
      }
      prevWheelAt = now;
      lastWheelAt = now;
      e.preventDefault();
      if (lock) {
        // Chained page: a STRONG flick separated by a real gap (momentum
        // tails are dense and decaying — they never satisfy the gap). The
        // mid-animation Math.round in go() is always safe: the scroll is
        // between two slides, so chaining pages exactly once per flick.
        if (strong && gap > 200) {
          acc = e.deltaY;
          go(acc > 0 ? 1 : -1);
        }
        return;
      }
      acc += e.deltaY;
      if (Math.abs(acc) >= 60) {
        go(acc > 0 ? 1 : -1);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "PageDown" && e.key !== "PageUp") return;
      userTouchedRef.current = true;
      e.preventDefault();
      if (lock) return;
      go(e.key === "ArrowDown" || e.key === "PageDown" ? 1 : -1);
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
      stopPoll();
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
      const idx = slides.findIndex((s) => s.getAttribute("data-slide-id") === focusId);
      if (idx === -1) return false;
      // Snap + scroll-anchoring fight programmatic scrolls while
      // content-visibility renders slides mid-flight — disable, jump,
      // re-enable after layout settles.
      const prevSnap = root.style.scrollSnapType;
      root.style.scrollSnapType = "none";
      root.scrollTo({ top: idx * root.clientHeight, behavior: "auto" });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.style.scrollSnapType = prevSnap;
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

    const compute = () => {
      raf = 0;
      const rootRect = root.getBoundingClientRect();
      const rootMid = rootRect.top + rootRect.height / 2;
      let best: string | null = null;
      let bestDist = Infinity;
      for (const k of root.querySelectorAll<HTMLElement>("[data-slide-id]")) {
        const r = k.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - rootMid);
        if (d < bestDist) {
          bestDist = d;
          best = k.getAttribute("data-slide-id");
        }
      }
      if (best) onActiveChange(best);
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
  }, [projects.length, onActiveChange]);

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

      <section className="flex h-[100dvh] snap-start snap-always flex-col items-center justify-center gap-4 px-6 pb-32 text-center">
        <div className="text-[clamp(4rem,16vw,7rem)] leading-none" aria-hidden>
          🏕️
        </div>
        <h2 className="text-3xl font-black uppercase tracking-tighter sm:text-4xl">
          ur .lol not on the board?
        </h2>
        <p className="max-w-xs text-sm text-muted-foreground">
          the wave is undefeated. submit ur project. let the market decide.
        </p>
        <Button onClick={onSubmit} size="lg" className="rounded-full px-8 font-black uppercase">
          <Plus className="size-5" /> submit ur .lol
        </Button>
        <p className="mt-6 max-w-sm text-[10px] leading-relaxed text-muted-foreground">
          votes are donations to the outdoor.lol survival fund. no refunds. no takebacks. 18+.
          not financial advice.{" "}
          <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
          <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
          <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
        </p>
      </section>
    </div>
  );
}
