import { Worker } from 'node:worker_threads';
import { MonitorError } from './contracts.js';
import type { ChangeSummary } from './insights.js';

export interface Analysis {
  resultJson: string; elapsedMs: number; materialChange: boolean;
  complete: boolean; changes: ChangeSummary | null;
  upstreamCostUsd?: number;
}
interface Pending {
  resolve: (analysis: Analysis) => void;
  reject: (error: MonitorError) => void;
  timer: NodeJS.Timeout;
}

function workerEntry(): URL {
  if (import.meta.url.endsWith('.js')) return new URL('./analysis-worker.js', import.meta.url);
  // Node workers started from tsx need their own TS loader. Production uses only dist/*.js.
  const loader = import.meta.resolve('tsx/esm/api');
  const file = new URL('./analysis-worker.ts', import.meta.url).href;
  const script = `import { tsImport } from ${JSON.stringify(loader)}; await tsImport(${JSON.stringify(file)}, ${JSON.stringify(import.meta.url)});`;
  return new URL('data:text/javascript,' + encodeURIComponent(script));
}

export class MonitorAnalyzer {
  private thread?: Worker;
  private readonly pending = new Map<number, Pending>();
  private sequence = 0;

  private start() {
    const thread = new Worker(workerEntry(), { env: {}, execArgv: [] });
    thread.on('message', (reply: Analysis & { id: number; error?: string }) => {
      const task = this.pending.get(reply.id);
      if (!task) return;
      clearTimeout(task.timer);
      this.pending.delete(reply.id);
      if (!this.pending.size) thread.unref();
      if (reply.error) task.reject(new MonitorError(503, 'ANALYSIS_FAILED'));
      else task.resolve({
        resultJson: reply.resultJson, elapsedMs: reply.elapsedMs, materialChange: reply.materialChange,
        complete: reply.complete, changes: reply.changes,
      });
    });
    const failed = () => { if (thread === this.thread) this.close(); };
    thread.on('error', failed);
    thread.on('exit', failed);
    return thread;
  }

  async analyze(product: string, json: string, previous?: string, processed = 0): Promise<Analysis> {
    if (this.pending.size >= 8) throw new MonitorError(503, 'MONITOR_BUSY');
    const thread = this.thread ??= this.start();
    thread.ref();
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.close(), 10_000);
      this.pending.set(id, { resolve, reject, timer });
      thread.postMessage({ id, product, json, previous, processed });
    });
  }

  close() {
    const thread = this.thread;
    this.thread = undefined;
    if (thread) void thread.terminate();
    for (const task of this.pending.values()) {
      clearTimeout(task.timer);
      task.reject(new MonitorError(503, 'MONITOR_UNAVAILABLE'));
    }
    this.pending.clear();
  }
}
