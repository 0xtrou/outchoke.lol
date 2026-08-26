"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { TIER_FX, MAX_PARTICLES } from "@/lib/fx";
import { IconGlyph } from "@/components/IconGlyph";
import type { IconToken } from "@/lib/icons";
import type { TierKey } from "@/lib/types";

// NOTE: no Web Worker here, deliberately. Particles are DOM nodes animated
// by CSS keyframes — they must live on the main thread, and shipping spawn
// math to a worker would only add postMessage latency to the hot path.
// Batching spawns into one rAF-flushed state update + capping concurrency
// by device class removes the jank a worker could never fix.

interface Particle {
  id: number;
  icon: IconToken;
  x: string; // %
  y: string; // %
  size: number;
  dx: string;
  dy: string;
  rise: string;
  rot: string;
  dur: number;
  kind: "rise" | "burst" | "rain";
}

export interface EffectsHandle {
  gift: (tier: TierKey, x?: number) => void;
  burstAt: (x: number, y: number, icons: IconToken[], count?: number, size?: number) => void;
  whale: () => void;
  banner: (text: string) => void;
}

let pid = 0;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Device-class particle budget: small screens / low-RAM phones get ~45% of
 *  the desktop chaos ceiling so launch-day whale stampedes don't melt them. */
function particleBudget(): number {
  if (typeof window === "undefined") return MAX_PARTICLES;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const small = Math.min(window.innerWidth, window.innerHeight) < 480;
  const weak = (nav.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2;
  return small || weak ? Math.round(MAX_PARTICLES * 0.45) : MAX_PARTICLES;
}

/**
 * TikTok-live particle engine: rising gifts, radial bursts, gold rain,
 * whale takeovers, screen shake + flash. Pure DOM + CSS keyframes (transform
 * and opacity only), capped particle count so a whale stampede can't melt a
 * phone. Spawns within a frame are coalesced into a single state update.
 */
export const EffectsLayer = forwardRef<EffectsHandle>(function EffectsLayer(_, ref) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [whaling, setWhaling] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [shake, setShake] = useState(false);
  const [bannerText, setBannerText] = useState<string | null>(null);

  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const pendingRef = useRef<Omit<Particle, "id">[]>([]);
  const rafRef = useRef(0);
  const budget = useMemo(particleBudget, []);

  // Every timeout flows through here so unmount can clear them all.
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
    return t;
  }, []);

  useEffect(() => {
    const ts = timers.current;
    const pending = pendingRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      pending.length = 0;
      for (const t of ts) clearTimeout(t);
      ts.clear();
    };
  }, []);

  // One rAF flush per frame: N spawned particles → 1 setState → 1 commit.
  const flush = useCallback(() => {
    rafRef.current = 0;
    const batch = pendingRef.current;
    pendingRef.current = [];
    if (batch.length === 0) return;
    if (document.hidden) return; // nobody's watching — drop the batch

    const spawned = batch.map((p) => ({ ...p, id: pid++ }));
    setParticles((prev) => {
      if (prev.length >= budget) return prev; // concurrency cap
      const room = budget - prev.length;
      return room >= spawned.length ? [...prev, ...spawned] : [...prev, ...spawned.slice(0, room)];
    });

    // One removal sweep per batch instead of a timer per particle.
    let maxDur = 0;
    const ids = new Set<number>();
    for (const p of spawned) {
      ids.add(p.id);
      if (p.dur > maxDur) maxDur = p.dur;
    }
    later(
      () =>
        setParticles((prev) =>
          prev.some((x) => ids.has(x.id)) ? prev.filter((x) => !ids.has(x.id)) : prev
        ),
      maxDur * 1000 + 150
    );
  }, [budget, later]);

  const spawn = useCallback(
    (p: Omit<Particle, "id">) => {
      if (document.hidden) return; // hidden tabs skip effects entirely
      pendingRef.current.push(p);
      if (!rafRef.current) rafRef.current = requestAnimationFrame(flush);
    },
    [flush]
  );

  const doShake = useCallback(() => {
    setShake(true);
    later(() => setShake(false), 600);
  }, [later]);

  const doFlash = useCallback(() => {
    setFlashOn(true);
    later(() => setFlashOn(false), 700);
  }, [later]);

  const gift = useCallback(
    (tier: TierKey, x?: number) => {
      const fx = TIER_FX[tier];
      const cx = x ?? rnd(20, 80);
      for (let i = 0; i < fx.particles; i++) {
        spawn({
          icon: pick(fx.icons),
          x: `${Math.min(96, Math.max(4, cx + rnd(-22, 22)))}%`,
          y: `${rnd(78, 92)}%`,
          size: rnd(fx.size[0], fx.size[1]),
          dx: `${rnd(-90, 90)}px`,
          dy: `${rnd(-160, -60)}px`,
          rise: `-${rnd(70, 95)}vh`,
          rot: `${rnd(-40, 40)}deg`,
          dur: rnd(1.9, 3.1),
          kind: "rise",
        });
      }
      if (fx.rain) {
        for (let i = 0; i < fx.rain; i++) {
          later(() => {
            spawn({
              icon: pick(["spark", "heart", "ice"]),
              x: `${rnd(0, 100)}%`,
              y: "0%",
              size: rnd(16, 34),
              dx: `${rnd(-40, 40)}px`,
              dy: "0px",
              rise: "110vh",
              rot: `${rnd(-180, 180)}deg`,
              dur: rnd(1.6, 2.8),
              kind: "rain",
            });
          }, i * 28);
        }
      }
      if (fx.shake) doShake();
      if (fx.flash) doFlash();
      if (fx.whale && !whaling) {
        setWhaling(true);
        later(() => setWhaling(false), 3600);
      }
    },
    [doFlash, doShake, later, spawn, whaling]
  );

  const burstAt = useCallback(
    (x: number, y: number, icons: IconToken[], count = 6, size = 26) => {
      for (let i = 0; i < count; i++) {
        spawn({
          icon: pick(icons),
          x: `${x}%`,
          y: `${y}%`,
          size: rnd(size * 0.7, size * 1.3),
          dx: `${rnd(-140, 140)}px`,
          dy: `${rnd(-140, 140)}px`,
          rise: "-40vh",
          rot: `${rnd(-60, 60)}deg`,
          dur: rnd(0.9, 1.5),
          kind: "burst",
        });
      }
    },
    [spawn]
  );

  const whale = useCallback(() => {
    gift("whale");
  }, [gift]);

  const banner = useCallback(
    (text: string) => {
      setBannerText(null);
      requestAnimationFrame(() => setBannerText(text));
      later(() => setBannerText(null), 4000);
    },
    [later]
  );

  useImperativeHandle(ref, () => ({ gift, burstAt, whale, banner }), [gift, burstAt, whale, banner]);

  return (
    <>
      <div
        className={`fixed inset-0 z-[80] pointer-events-none overflow-hidden [contain:layout_style_paint] ${
          shake ? "shake-hard" : ""
        }`}
        aria-hidden
      >
        {particles.map((p) => (
          <span
            key={p.id}
            className="particle"
            style={
              {
                "--x": p.x,
                "--y": p.y,
                "--size": `${p.size}px`,
                "--dx": p.dx,
                "--dy": p.dy,
                "--rise": p.rise,
                "--rot": p.rot,
                "--dur": `${p.dur}s`,
                "--kind": p.kind,
              } as React.CSSProperties
            }
          >
            <IconGlyph icon={p.icon} className="size-full" strokeWidth={1.8} />
          </span>
        ))}
        {whaling && <IconGlyph icon="whale" className="whale-fly" strokeWidth={1.8} />}
      </div>
      {flashOn && <div className="flash" aria-hidden />}
      {bannerText && (
        <div
          className="banner-pop fixed left-1/2 top-20 z-[9999] -translate-x-1/2 rounded-full px-8 py-4 text-base font-black tracking-wide uppercase glass border-2 border-primary/50 shadow-[0_0_40px_-10px_var(--color-primary)] max-w-[92vw] text-center"
          role="status"
        >
          {bannerText}
        </div>
      )}
    </>
  );
});
