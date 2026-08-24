"use client";

import { useEffect, useRef, useState } from "react";

interface CountUpProps {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
}

/** FOMO counter — snaps upward with an ease-out tween whenever value grows. */
export function CountUp({ value, format = (n) => n.toLocaleString("en-US"), duration = 700, className }: CountUpProps) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (value === fromRef.current) return;
    if (document.hidden) {
      // rAF is paused in background tabs anyway — snap instead of queueing
      // a catch-up tween for frames nobody sees.
      cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    const from = fromRef.current;
    const to = value;
    const t0 = performance.now();
    cancelAnimationFrame(rafRef.current);
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) rafRef.current = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  return <span className={className}>{format(display)}</span>;
}
