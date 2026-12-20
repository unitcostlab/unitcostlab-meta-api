import { parentPort } from 'node:worker_threads';
import { limits, productBySlug, incomplete } from './contracts.js';
import { monitors } from './registry.js';

import { reportChanges } from './insights.js';

interface Task { id: number; product: string; json: string; previous?: string; processed: number }
parentPort!.on('message', ({ id, product, json, previous, processed }: Task) => {
  const started = performance.now();
  try {
    const monitor = productBySlug(monitors, product);
    const input = JSON.parse(json);
    const result = monitor.analyze(monitor.schema.parse(input));
    const complete = !input.samples.slice(processed).some(incomplete);
    const resultJson = JSON.stringify(result, (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Invalid number');
      return value;
    });
    if (!resultJson?.startsWith('{') || resultJson === '{}' || Buffer.byteLength(resultJson) > limits.max_report_bytes) {
      throw new Error('Invalid report');
    }
    const changes = previous ? reportChanges(previous, resultJson) : null;
    const materialChange = changes === null || changes.changed_fields.length > 0;
    parentPort!.postMessage({ id, resultJson, materialChange, complete, changes, elapsedMs: Math.ceil(performance.now() - started) });
  } catch {
    parentPort!.postMessage({ id, error: 'ANALYSIS_FAILED' });
  }
});
