import { pythonMonitor } from './monitor-workflows-python.js';
import { makeMonitor, n8nMonitor } from './monitor-workflows-blueprints.js';

/** Only public, registry-owned scenario inputs belong in a download. */
export function monitorWorkflow(
  format: 'python' | 'n8n' | 'make', slug: string, scenarioId: string, input: unknown,
): string {
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || !/^B[0-9]{3}$/.test(scenarioId) ||
      !input || typeof input !== 'object' || !('samples' in input) || !Array.isArray(input.samples)) {
    throw new TypeError('Invalid monitor scenario');
  }
  const job = JSON.stringify({
    product: slug, input, report_mode: 'changes_only', max_credits: 24, interval_hours: 24, retention_days: 14,
  });
  if (Buffer.byteLength(job) > 65536 || /\{\{/.test(job)) throw new TypeError('Unsafe workflow data');
  switch (format) {
    case 'python': return pythonMonitor(scenarioId, job);
    case 'n8n': return JSON.stringify(n8nMonitor(slug, scenarioId, job), null, 2) + '\n';
    case 'make': return JSON.stringify(makeMonitor(slug, scenarioId, job), null, 2) + '\n';
    default: throw new TypeError('Unsupported monitor format');
  }
}
