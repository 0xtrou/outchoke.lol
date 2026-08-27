/// <reference lib="webworker" />
/**
 * Compute factory host — thin. All job implementations live in the shared
 * registry (lib/compute-jobs.ts), which is imported verbatim here and on the
 * main thread (fallback path), so both hosts run identical code.
 */
import { runComputeJob, type ComputeJobKind } from "../lib/compute-jobs";

interface WorkerRequest {
  jobId: number;
  kind: ComputeJobKind;
  payload: unknown;
}

self.onmessage = (ev: MessageEvent) => {
  const { jobId, kind, payload } = ev.data as WorkerRequest;
  void (async () => {
    try {
      const result = await runComputeJob(kind, payload);
      (self as unknown as Worker).postMessage({ jobId, result });
    } catch (e) {
      (self as unknown as Worker).postMessage({ jobId, error: String(e) });
    }
  })();
};
