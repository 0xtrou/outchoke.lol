"use client";

/**
 * Compute factory — THE off-main-thread compute service. One pooled worker,
 * one dispatch protocol, every job typed by lib/compute-jobs.ts.
 *
 * Rules:
 *  • Main thread NEVER runs feature computes — call `compute.run(kind, payload)`.
 *    A promise comes back; React state commits belong in the caller.
 *  • Every call may pass `fallback` — the SAME job implemented via the shared
 *    registry, used only when workers are blocked (CSP) or a job times out.
 *    Fail-open: UI degrades to main-thread speed before it ever freezes.
 *  • One worker per tab, lazily spawned; death is sticky for a cooldown so a
 *    hostile environment can't cause respawn storms.
 */

import type { ComputeJobKind, ComputeJobs } from "./compute-jobs";

const WORKER_URL = new URL("../workers/compute.worker.ts", import.meta.url);
const DEFAULT_TIMEOUT_MS = 2500;
const DEATH_COOLDOWN_MS = 30_000;

type JobResult<K extends ComputeJobKind> = ComputeJobs[K]["result"];
type JobPayload<K extends ComputeJobKind> = ComputeJobs[K]["payload"];

interface PendingJob {
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface WorkerRequest {
  jobId: number;
  kind: ComputeJobKind;
  payload: unknown;
}

class ComputeService {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, PendingJob>();
  private bornDeadUntil = 0;

  private ensure(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof window === "undefined" || typeof Worker === "undefined") return null;
    if (Date.now() < this.bornDeadUntil) return null; // cooldown after a death
    try {
      const w = new Worker(WORKER_URL, { type: "module" });
      w.onmessage = (ev: MessageEvent) => {
        const { jobId, result, error } = ev.data as {
          jobId: number;
          result?: unknown;
          error?: string;
        };
        const p = this.pending.get(jobId);
        if (!p) return;
        this.pending.delete(jobId);
        clearTimeout(p.timer);
        if (error !== undefined) p.reject(new Error(error));
        else p.resolve(result);
      };
      w.onerror = () => {
        // Script blocked (CSP) or crashed — fail open to main-thread
        // fallbacks and cool down before probing again.
        this.bornDeadUntil = Date.now() + DEATH_COOLDOWN_MS;
        this.kill();
      };
      this.worker = w;
      return w;
    } catch {
      this.bornDeadUntil = Date.now() + DEATH_COOLDOWN_MS;
      return null;
    }
  }

  private kill() {
    try {
      this.worker?.terminate();
    } catch {
      /* already gone */
    }
    this.worker = null;
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("compute worker died"));
    }
    this.pending.clear();
  }

  /** Spawn (or return) the worker; null when unavailable/cooldown. */
  probe(): Worker | null {
    return this.ensure();
  }

  /**
   * Run a registered job. With `fallback`, always resolves (worker or main
   * thread); without one, rejects when no worker is available/alive.
   */
  run<K extends ComputeJobKind>(
    kind: K,
    payload: JobPayload<K>,
    opts?: { timeoutMs?: number; fallback?: (p: JobPayload<K>) => JobResult<K> | Promise<JobResult<K>> }
  ): Promise<JobResult<K>> {
    const fallback = opts?.fallback;
    const spawn = this.ensure();
    if (!spawn) {
      return fallback
        ? Promise.resolve().then(() => fallback!(payload))
        : Promise.reject(new Error(`compute worker unavailable (${kind})`));
    }

    const jobId = ++this.seq;
    return new Promise<JobResult<K>>((resolve, reject) => {
      const timer = setTimeout(
        () => {
          const p = this.pending.get(jobId);
          if (!p) return;
          this.pending.delete(jobId);
          // First strike kills the worker entirely; remaining pending jobs
          // reject via kill() and ride their own fallbacks.
          this.kill();
          if (fallback) {
            Promise.resolve()
              .then(() => fallback!(payload))
              .then(resolve, reject);
          } else {
            reject(new Error(`compute job timed out: ${kind}`));
          }
        },
        opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS
      );
      this.pending.set(jobId, { resolve: resolve as (v: unknown) => void, reject, timer });
      const req: WorkerRequest = { jobId, kind, payload };
      try {
        spawn.postMessage(req);
      } catch {
        clearTimeout(timer);
        this.pending.delete(jobId);
        if (fallback) {
          Promise.resolve()
            .then(() => fallback!(payload))
            .then(resolve, reject);
        } else {
          reject(new Error(`compute postMessage failed (${kind})`));
        }
      }
    });
  }
}

export const compute = new ComputeService();
