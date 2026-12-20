import { logEvent } from '../core/logger.js';
import type { MonitorStore } from './store.js';

// A tick is bounded even after downtime. The worker never receives account data.
export async function runDue(store: MonitorStore, now?: number) {
  const clock = () => now ?? Date.now();
  const totals = { expired: 0, reported: 0, unchanged: 0, empty: 0, failed: 0 };
  if (store.isClosed) return totals;
  totals.expired = store.purge(clock());
  for (let i = 0; i < 8 && !store.isClosed; i++) {
    const job = store.takeDue(clock());
    if (!job) break;
    let analysis = null;
    if (job.input_json) {
      try {
        analysis = await store.analyzer.analyze(job.product, job.input_json, job.previous ?? undefined, job.reported_count);
      } catch {
        if (store.isClosed) break;
        logEvent({ level: 'warn', event: 'monitor_analysis_failed', charged: false, meta: { product: job.product } });
      }
    }
    const published = store.finishRun(job, analysis, clock());
    if (published) {
      if (published === 'NO_CHANGE') totals.unchanged++;
      else if (analysis) totals.reported++;
      else if (job.input_json) totals.failed++;
      else totals.empty++;
    }
  }
  if (!store.isClosed) await store.webhook.drain();
  return totals;
}

export function startMonitorScheduler(store: MonitorStore) {
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;

  function schedule(delay: number) {
    timer = setTimeout(() => {
      running = runDue(store).then(() => undefined, () => {
        logEvent({ level: 'error', event: 'monitor_tick_failed', charged: false });
      }).finally(() => {
        if (!stopped && !store.isClosed) schedule(5_000);
      });
    }, delay);
    timer.unref();
  }
  schedule(0);
  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
