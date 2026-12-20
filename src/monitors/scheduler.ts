import { logEvent } from '../core/logger.js';
import { parseEnabledToolsEnv } from '../shells/mcp-server.js';
import { MonitorError } from './contracts.js';
import type { MonitorStore } from './store.js';

// A tick is bounded even after downtime. The worker never receives account data.
export async function runDue(store: MonitorStore, now?: number) {
  const clock = () => now ?? Date.now();
  const totals = { expired: 0, reported: 0, unchanged: 0, empty: 0, failed: 0 };
  if (store.isClosed || parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS)) return totals;
  totals.expired = store.purge(clock());
  for (let i = 0; i < 8 && !store.isClosed; i++) {
    const job = store.takeDue(clock());
    if (!job) break;
    let analysis = null;
    let failure = 'FAILED';
    if (job.input_json) {
      try {
        analysis = job.recipe_id ? await store.checkRecipe(job)
          : await store.analyzer.analyze(job.product, job.input_json, job.previous ?? undefined, job.reported_count);
      } catch (err) {
        if (store.isClosed) break;
        if (err instanceof MonitorError && err.status === 402) failure = 'INSUFFICIENT_CREDITS';
        logEvent({ level: 'warn', event: 'monitor_analysis_failed', charged: false, meta: { product: job.product } });
      }
    }
    const executed = analysis;
    let published;
    try {
      published = store.finishRun(job, analysis, clock(), failure);
    } catch (err) {
      // A concurrent debit can win after preflight. The original transaction
      // has rolled back, so persist just the failed interval, never its result.
      if (!job.recipe_id || !analysis) throw err;
      failure = err instanceof MonitorError && err.status === 402 ? 'INSUFFICIENT_CREDITS' : 'FAILED';
      logEvent({ level: 'warn', event: 'monitor_publish_failed', charged: false, meta: { product: job.product } });
      published = store.finishRun(job, null, clock(), failure);
      analysis = null;
    }
    if (published) {
      if (job.recipe_id) store.recordCheck(job, executed, analysis ? 200 : failure === 'INSUFFICIENT_CREDITS' ? 402 : 503);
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
  if (!parseEnabledToolsEnv(process.env.UNITCOSTLAB_ENABLED_TOOLS)) schedule(0);
  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
