"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import type { Chart, KLineData } from "klinecharts";

/** Cached klinecharts module — enables synchronous dispose on remount
 *  (a stale async dispose was killing the NEW chart on the same host node
 *  whenever a slide remounted, leaving the chart blank until a tf click). */
let kline: typeof import("klinecharts") | null = null;
import type { Candle } from "@/lib/candles";
import { subscribeChartTick } from "@/lib/chartTick";

interface CandlesProps {
  projectId: string;
  metric: "usd" | "taps" | "ppc";
  tf: number; // seconds
}

function cssVar(name: string): string {
  if (typeof window === "undefined") return "#888888";
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || "#888888";
}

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

async function fetchCandles(projectId: string, metric: string, tf: number): Promise<Candle[]> {
  const res = await fetch(
    `/api/candles?project=${encodeURIComponent(projectId)}&metric=${metric}&tf=${tf}`,
    { cache: "no-store" }
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { candles: Candle[] };
  return data.candles ?? [];
}

/**
 * TradingView-style candle chart (KLineCharts v10). "Price" = cumulative
 * metric, so every candle is the pump. Live votes/taps nudge the last bar
 * via the per-project chart-tick store → subscribeBar callback — only events
 * for THIS project trigger a refetch, throttled to ~4/s in bursts.
 */
export function Candles({ projectId, metric, tf }: CandlesProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const barCbRef = useRef<((d: KLineData) => void) | null>(null);
  const propsRef = useRef({ projectId, metric, tf });
  propsRef.current = { projectId, metric, tf };
  const { resolvedTheme } = useTheme();
  const [tick, setTick] = useState(0);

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
          if (candles.length) callback(candles.map((c) => ({ ...c })), { forward: false, backward: false });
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

      resizeObs = new ResizeObserver(() => c.resize());
      resizeObs.observe(host);
      window.dispatchEvent(new Event("outdoor-chart-init"));
    })();

    return () => {
      disposed = true;
      resizeObs?.disconnect();
      barCbRef.current = null;
      chartRef.current = null;
      if (kline && hostRef.current) kline.dispose(hostRef.current);
    };
  }, []);

  // metric / timeframe change → new symbol identity reloads via the loader
  useEffect(() => {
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
      const up = cssVar("--primary"); // acid green = pump
      const down = cssVar("--hot"); // degen magenta
      chart.setStyles({
        grid: {
          // Price ticks on $/tap scales are dense — horizontal gridlines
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
    window.addEventListener("outdoor-chart-init", onInit);
    return () => window.removeEventListener("outdoor-chart-init", onInit);
  }, [resolvedTheme]);

  // live nudge: refetch and push the last bar through subscribeBar
  useEffect(() => {
    if (!tick) return;
    if (document.hidden) return; // invisible chart — next visible tick resyncs
    let cancelled = false;
    (async () => {
      if (!barCbRef.current) return;
      const { projectId: p, metric: m, tf: t } = propsRef.current;
      const candles = await fetchCandles(p, m, t);
      const last = candles[candles.length - 1];
      if (!cancelled && last && barCbRef.current) barCbRef.current({ ...last });
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return <div ref={hostRef} className="h-full w-full" />;
}
