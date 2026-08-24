import type { LiveEvent } from "./types";

let seq = 0;

/** Monotonic-ish timestamp: ms * 1024 + counter, avoids same-ms cursor misses. */
export function eventTs(): number {
  return Date.now() * 1024 + (seq = (seq + 1) & 1023);
}

export function makeEvent(e: Omit<LiveEvent, "id" | "ts">): LiveEvent {
  return { ...e, id: `${Date.now().toString(36)}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, ts: eventTs() };
}

export function parseEvent(raw: string): LiveEvent | null {
  try {
    const e = JSON.parse(raw) as LiveEvent;
    if (typeof e?.ts === "number" && typeof e?.type === "string") return e;
    return null;
  } catch {
    return null;
  }
}
