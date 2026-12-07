"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { createPortal } from "react-dom";
import { useTheme } from "next-themes";
import { Maximize2, Minimize2 } from "lucide-react";
import type { AxisCreateRangeParams, AxisRange, Chart, KLineData } from "klinecharts";
import type { Candle } from "@/lib/candles";
import { subscribeChartTick } from "@/lib/chartTick";
import { FQ, cachedFetch } from "@/lib/fastquery";
import { ChartDisclaimer } from "@/components/ChartDisclaimer";
import { cn } from "@/lib/utils";

interface CandlesProps {
  projectId: string;
  metric: "usd" | "taps" | "ppc";
  tf: number; // seconds
  title?: string; // fullscreen header
  value?: string; // current value chip
  tfs?: Array<[string, number]>; // timeframe tabs shown in fullscreen
  onTfChange?: (tf: number) => void;
  /** Y-axis headroom multiplier: axis max = high + (mult-1)×range. 3 → the
   *  top of the scale sits ≥3× above the highest candle in the batch. */
  yHeadroom?: number;
}

/** Cached klinecharts module — enables synchronous dispose on remount
 *  (a stale async dispose was killing the NEW chart on the same host node
 *  whenever a slide remounted, leaving the chart blank until a tf click). */
let kline: typeof import("klinecharts") | null = null;

function cssVar(name: string): string {
  if (typeof window === "undefined") return "#888888";
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || "#888888";
}

// Binance up-green (#0ECB81). The acid theme green was too bright to read
// axis/price numbers against — this one carries both themes cleanly.
const BINANCE_UP = "#0ECB81";

// Minimum spacing between live-tick refetches for the SAME mounted chart.
const TICK_MIN_REFRESH_MS = 1500;

function periodFor(tf: number) {
  return tf === 60
    ? { span: 1, type: "minute" as const }
    : tf === 900
      ? { span: 15, type: "minute" as const }
      : tf === 3600
        ? { span: 1, type: "hour" as const }
        : { span: 1, type: "day" as const };
}

function symbolIdentity(projectId: string, metric: string, tf: number) {
  return {
    ticker: `${projectId}:${metric}:${tf}`,
    pricePrecision: 2,
    volumePrecision: 0,
  };
}

// OHLCV via FastQuery read-through: first view hits the wire, every later
// view (same project/metric/tf — remounts, revisits, restored tabs) serves
// from the precache tiers while a rebuild runs quietly behind it. 30s TTL
// mirrors the endpoint's own s-maxage.
async function fetchCandles(projectId: string, metric: string, tf: number): Promise<Candle[]> {
  try {
    return await cachedFetch(FQ.ohlcvKey(projectId, metric, tf), {
      ttl: 30_000,
      fetcher: async () => {
        const res = await fetch(
          `${BASE_PATH}/api/ohlcv?project=${encodeURIComponent(projectId)}&metric=${metric}&tf=${tf}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { candles: Candle[] };
        return data.candles ?? [];
      },
    });
  } catch {
    return [];
  }
}

/** Fill the OHLCV read-through cache BEFORE a chart mounts — the feed calls
 *  this for neighbor slides so a swipe paints candles from the precache
 *  instead of awaiting the network (stale-but-present entries still block
 *  getBars on a revalidation round-trip). Defaults are the identity every
 *  embedded slide chart boots with; fire-and-forget, failures are swallowed
 *  by fetchCandles. */
export function warmCandles(projectId: string, metric: "usd" | "taps" | "ppc" = "ppc", tf = 900): void {
  void fetchCandles(projectId, metric, tf);
}

/**
 * Candle chart (KLineCharts v10). "Power" = cumulative
 * metric, so every candle is the pump. Live pumps/taps nudge the last bar
 * via the per-project chart-tick store → subscribeBar callback. Fullscreen
 * mode (pro trading view) on every instance.
 */
export function Candles({ projectId, metric, tf, title, value, tfs, onTfChange, yHeadroom = 1 }: CandlesProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const barCbRef = useRef<((d: KLineData) => void) | null>(null);
  const propsRef = useRef({ projectId, metric, tf, yHeadroom });
  propsRef.current = { projectId, metric, tf, yHeadroom };
  const { resolvedTheme } = useTheme();
  const [tick, setTick] = useState(0);
  const [empty, setEmpty] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);
  const [overlayFs, setOverlayFs] = useState(false); // iOS fallback
  const centeredRef = useRef(false); // first-load centering latch, per view

  // Scoped live ticks for this chart's project only.
  useEffect(() => subscribeChartTick(projectId, () => setTick((t) => t + 1)), [projectId]);

  // Ticks that arrive while the tab is hidden are skipped — resync once on
  // return so the last bar can't go stale.
  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) setTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // init / dispose + data loader (v10 API)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let resizeObs: ResizeObserver | null = null;

    (async () => {
      kline ??= await import("klinecharts");
      if (disposed || !hostRef.current) return;
      const { init } = kline;
      const c = init(hostRef.current);
      if (!c) return;
      chartRef.current = c;

      c.setDataLoader({
        getBars: async ({ callback }) => {
          const { projectId: p, metric: m, tf: t } = propsRef.current;
          const candles = await fetchCandles(p, m, t);
          setEmpty(!candles.length);
          if (candles.length) {
            callback(candles.map((c) => ({ ...c })), { forward: false, backward: false });
            // Sparse first load: klinecharts anchors the bars to the right
            // edge, so a handful of candles huddle right with a blank left
            // half. Center the block once per (project, metric, tf) view —
            // the latch keeps later history fetches from yanking the scroll.
            if (!centeredRef.current) {
              centeredRef.current = true;
              requestAnimationFrame(() => {
                const c = chartRef.current;
                const host = hostRef.current;
                if (!c || !host) return;
                const bs = c.getBarSpace();
                const dataW = candles.length * (bs.bar + bs.gapBar);
                const w = host.clientWidth;
                if (dataW > 0 && dataW < w - 20) {
                  c.setOffsetRightDistance(Math.round((w - dataW) / 2));
                }
              });
            }
          }
        },
        subscribeBar: ({ callback }) => {
          barCbRef.current = callback;
        },
        unsubscribeBar: () => {
          barCbRef.current = null;
        },
      });

      // Initial load: symbol identity must be set AFTER the loader and must
      // match current props — a constant ticker meant klinecharts deduped it
      // and the chart stayed empty until a timeframe click.
      const { projectId: p0, metric: m0, tf: t0 } = propsRef.current;
      c.setSymbol(symbolIdentity(p0, m0, t0));
      c.setPeriod(periodFor(t0));

      // Price-scale padding: without a top gap the y-range hugs the data
      // min/max and wicks render at the exact canvas edge (visually tangling
      // with anything near the top of the chart). yHeadroom > 1 additionally
      // stretches the axis top well above the batch high (e.g. 3× on the
      // feed) so there's always visible zoom-out room. Library's own knob —
      // applies to every chart instance incl. fullscreen.
      const headroom = propsRef.current.yHeadroom ?? 1;
      c.overrideYAxis({
        gap: { top: 14, bottom: 6 },
        ...(headroom > 1
          ? {
              createRange: ({ defaultRange }: AxisCreateRangeParams): AxisRange => {
                const { from, to, range } = defaultRange;
                if (!(range > 0) || !Number.isFinite(from) || !Number.isFinite(to)) return defaultRange;
                // guarantee: axis top ≥ headroom × the batch high
                const newTo = Math.max(to + range * (headroom - 1), to * headroom);
                const newRange = newTo - from;
                return {
                  from,
                  to: newTo,
                  range: newRange,
                  realFrom: from,
                  realTo: newTo,
                  realRange: newRange,
                  displayFrom: from,
                  displayTo: newTo,
                  displayRange: newRange,
                };
              },
            }
          : {}),
      });

      resizeObs = new ResizeObserver(() => c.resize());
      resizeObs.observe(host);
      window.dispatchEvent(new Event("outchoke-chart-init"));
    })();

    return () => {
      disposed = true;
      resizeObs?.disconnect();
      barCbRef.current = null;
      chartRef.current = null;
      if (kline && hostRef.current) kline.dispose(hostRef.current);
    };
  }, [overlayFs]); // re-init only for the overlay fallback (host re-parents)

  // metric / timeframe change → new symbol identity reloads via the loader;
  // re-arm the latch so the new view centers too
  useEffect(() => {
    centeredRef.current = false;
    setEmpty(false);
    const chart = chartRef.current;
    if (!chart) return;
    chart.setSymbol(symbolIdentity(projectId, metric, tf));
    chart.setPeriod(periodFor(tf));
  }, [projectId, metric, tf]);

  // theme-aware styles
  useEffect(() => {
    const apply = () => {
      const chart = chartRef.current;
      if (!chart) return;
      const fg = cssVar("--foreground");
      const muted = cssVar("--muted-foreground");
      const up = BINANCE_UP; // binance green = pump
      const down = cssVar("--hot"); // degen magenta
      chart.setStyles({
        grid: {
          // Power-scale ticks are dense — horizontal gridlines
          // turned into noise. Off entirely; crosshair carries the reading.
          horizontal: { show: false },
          vertical: { show: false },
        },
        candle: {
          bar: {
            upColor: up,
            downColor: down,
            noChangeColor: muted,
            upBorderColor: up,
            downBorderColor: down,
            upWickColor: up,
            downWickColor: down,
          },
          priceMark: {
            high: { show: false },
            low: { show: false },
            last: { show: true, upColor: up, downColor: down, noChangeColor: muted },
          },
        },
        indicator: {
          bars: [{ upColor: up, downColor: down, noChangeColor: muted }],
        },
        xAxis: {
          axisLine: { show: false },
          tickLine: { show: false },
          tickText: { color: muted, size: 9 },
        },
        yAxis: {
          axisLine: { show: false },
          tickLine: { show: false },
          tickText: { color: muted, size: 9 },
        },
        crosshair: {
          horizontal: {
            line: { color: fg, style: "dashed", dashedValue: [4, 4] },
            text: { backgroundColor: fg, color: cssVar("--background") },
          },
          vertical: {
            line: { color: fg, style: "dashed", dashedValue: [4, 4] },
            text: { backgroundColor: fg, color: cssVar("--background") },
          },
        },
      });
    };
    apply();
    const onInit = () => apply();
    window.addEventListener("outchoke-chart-init", onInit);
    return () => window.removeEventListener("outchoke-chart-init", onInit);
  }, [resolvedTheme, nativeFs, overlayFs]);

  // live nudge: refetch and push the last bar through subscribeBar. Rate
  // floor of 1.5s — server buckets aggregate on a 5s cron anyway, so anything
  // faster is wasted network + JSON.parse of the whole series for one number.
  const lastTickRunRef = useRef(0);
  const tickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!tick) return;
    if (document.hidden) return; // invisible chart — next visible tick resyncs
    let cancelled = false;
    const run = async () => {
      lastTickRunRef.current = Date.now();
      if (cancelled || !barCbRef.current) return;
      const { projectId: p, metric: m, tf: t } = propsRef.current;
      const candles = await fetchCandles(p, m, t);
      if (cancelled) return;
      setEmpty(!candles.length);
      const last = candles[candles.length - 1];
      if (!cancelled && last && barCbRef.current) barCbRef.current({ ...last });
    };
    const wait = Math.max(0, TICK_MIN_REFRESH_MS - (Date.now() - lastTickRunRef.current));
    if (wait === 0) void run();
    else tickTimerRef.current = setTimeout(() => { tickTimerRef.current = null; void run(); }, wait);
    return () => {
      cancelled = true;
      if (tickTimerRef.current) {
        clearTimeout(tickTimerRef.current);
        tickTimerRef.current = null;
      }
    };
  }, [tick]);

  // Native fullscreen tracking (browser handles ESC)
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onFsChange = () => setNativeFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Overlay fallback (iOS Safari has no element fullscreen): ESC + scroll
  // lock + touch guard. The touchmove guard (non-passive, document-level)
  // kills page scroll/rubber-band for touches OUTSIDE the chart stage so a
  // swipe can never chain into the feed or toggle Safari's UI; the chart's
  // own pan/pinch inside .fs-stage is untouched.
  useEffect(() => {
    if (!overlayFs) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOverlayFs(false);
    };
    window.addEventListener("keydown", onKey);
    const guard = (e: TouchEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.(".fs-stage")) e.preventDefault();
    };
    document.addEventListener("touchmove", guard, { passive: false });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("touchmove", guard);
      document.body.style.overflow = prev;
    };
  }, [overlayFs]);

  const enterFullscreen = async () => {
    const el = wrapRef.current;
    if (el?.requestFullscreen) {
      try {
        // hide browser chrome where supported (Android)
        await el.requestFullscreen({ navigationUI: "hide" });
        return;
      } catch {
        /* fall through to overlay */
      }
    }
    setOverlayFs(true);
  };

  const exitFullscreen = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
    }
    setOverlayFs(false);
  };

  const chartNode = <div ref={hostRef} className="fs-host min-h-0 w-full flex-1" />;

  // Timeframe tabs for the fullscreen headers. The inline chart keeps the
  // parent's own tab row — these only render inside fullscreen (fs-bar is
  // display:none unless :fullscreen; the overlay only exists when open).
  const tfTabs =
    tfs && onTfChange ? (
      <div className="glass flex shrink-0 items-center gap-0.5 rounded-full border p-0.5">
        {tfs.map(([label, val]) => (
          <button
            key={val}
            onClick={() => onTfChange(val)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-black tabular-nums transition-colors",
              tf === val ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={tf === val}
          >
            {label}
          </button>
        ))}
      </div>
    ) : null;

  // Overlay fallback — only where element fullscreen doesn't exist (iPhone
  // Safari). Portaled to <body>: feed slides sit in content-visibility
  // wrappers whose layout containment makes position:fixed size to the SLIDE
  // box, not the viewport — outside the tree it's truly inset-0 full screen.
  // Carries .chart-fs so wheel/touch events over it never page the feed.
  if (overlayFs) {
    return createPortal(
      <div
        className="chart-fs chart-fs-overlay fixed inset-0 z-[130] flex h-dvh flex-col gap-2 overflow-hidden bg-background/95 backdrop-blur"
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-black uppercase tracking-widest">
            <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" aria-hidden />
            <span className="truncate">
              {title ?? "OUTCHOKE"} <span className="text-primary">· POWER</span>
            </span>
            {value && <span className="text-primary tabular-nums">{value}</span>}
          </div>
          {tfTabs}
          <button
            onClick={exitFullscreen}
            className="glass shrink-0 rounded-full border p-2 hover:text-primary"
            aria-label="exit fullscreen"
          >
            <Minimize2 className="size-4" />
          </button>
        </div>
        <div className="fs-stage relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border">
          {chartNode}
          <ChartDisclaimer className="px-2 pb-1.5" />
        </div>
      </div>,
      document.body
    );
  }

  // Native browser fullscreen lives on this container (see globals.css
  // .chart-fs:fullscreen) — real fullscreen, ESC handled by the browser.
  return (
    <div ref={wrapRef} className="chart-fs group relative flex h-full w-full flex-col">
      <div className="fs-bar">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-black uppercase tracking-widest">
          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" aria-hidden />
          <span className="truncate">
            {title ?? "OUTCHOKE"} <span className="text-primary">· POWER</span>
          </span>
          {value && <span className="text-primary tabular-nums">{value}</span>}
        </div>
        {tfTabs}
        {nativeFs && (
          <button
            onClick={exitFullscreen}
            className="glass shrink-0 rounded-lg border p-1.5 text-muted-foreground hover:text-primary"
            aria-label="exit fullscreen"
          >
            <Minimize2 className="size-4" />
          </button>
        )}
      </div>
      {chartNode}
      <ChartDisclaimer className="px-2 pb-1.5" />
      {empty && (
        <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center">
          <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">
            No available data
          </span>
        </div>
      )}
      {!nativeFs && (
        <button
          onClick={enterFullscreen}
          className="glass absolute right-10 top-2 z-10 rounded-lg border p-1.5 text-muted-foreground opacity-50 transition-opacity hover:text-primary hover:opacity-100 focus-visible:opacity-100"
          aria-label="fullscreen chart"
        >
          <Maximize2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}
