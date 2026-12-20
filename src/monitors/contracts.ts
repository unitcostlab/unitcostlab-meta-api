import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import type { hiring } from './hiring.js';
import type { MonitorDefinition } from './types.js';

export const limits = {
  max_body_bytes: 65_536, max_input_bytes: 65_536, max_report_bytes: 32_768,
  max_samples: 64, max_jobs_per_key: 10, max_credits_per_job: 1_000,
  min_interval_hours: 1, max_interval_hours: 168, max_retention_days: 30,
  max_pages_per_run: 0, max_cost_per_run_usd: 0, max_monthly_cost_usd: 0,
} as const;

export class MonitorError extends Error {
  constructor(
    readonly status: 400 | 401 | 402 | 404 | 409 | 413 | 503,
    code: string,
    readonly detail: Record<string, unknown> = {},
  ) { super(code); }
}

export function parse<I extends z.ZodTypeAny>(schema: I, value: unknown): z.output<I> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new MonitorError(400, 'VALIDATION_ERROR', {
      issues: result.error.issues.slice(0, 8).map(i => ({ path: i.path.join('.').slice(0, 120), code: i.code })),
    });
  }
  return result.data;
}

export const previewSchema = z.strictObject({ product: z.string().min(1).max(100), input: z.unknown() });
export const jobSchema = previewSchema.extend({
  interval_hours: z.number().int().min(limits.min_interval_hours).max(limits.max_interval_hours).default(24),
  retention_days: z.number().int().min(1).max(limits.max_retention_days).default(14),
  report_mode: z.enum(['all_updates', 'changes_only']).optional(),
  max_credits: z.number().int().positive().max(limits.max_credits_per_job),
});
export type JobSpec = z.output<typeof jobSchema>;

const samples = boundedArray(z.object({
  observed_at: z.string().max(40).datetime({ offset: true }).refine(s => Number.isFinite(Date.parse(s))),
}).passthrough(), limits.max_samples, 1);
export const appendSchema = z.strictObject({ samples });
type Sample = z.output<typeof samples>[number];

export function productBySlug(products: readonly MonitorDefinition[], slug: string) {
  const product = products.find(p => p.slug === slug);
  if (!product) throw new MonitorError(400, 'UNKNOWN_MONITOR');
  if (!Number.isSafeInteger(product.credits) || product.credits <= 0 || product.credits > limits.max_credits_per_job) {
    throw new MonitorError(503, 'INVALID_MONITOR_PRICE');
  }
  return product;
}

// Preserve array order (e.g. search rank), ignore JSON object key order.
// Depth is bounded before walking possibly invalid, caller-supplied objects.
function ordered(value: unknown, depth = 0): unknown {
  if (depth > 16) throw new MonitorError(400, 'INPUT_TOO_DEEP');
  if (Array.isArray(value)) return value.map(v => ordered(v, depth + 1));
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(obj).sort().map(k => [k, ordered(obj[k], depth + 1)]));
  }
  return value;
}

// Only called after validating the product schema. A replayed posting is
// different from distinct postings for the same internal job.
export function incomplete(s: Sample): boolean {
  if (s.complete === false || s.coverage_complete === false || s.truncated === true ||
      s.organic_urls === null || s.visible_citations === null || s.background_links === null) return true;
  if (!s.board) return false;
  const board = s.board as NonNullable<z.output<typeof hiring.schema>['samples'][number]['board']>;
  if (board.provider === 'greenhouse' && board.jobs.length !== board.total) return true;
  const postings = new Set<string>();
  const regional = board.jobs.some(job => job.regions);
  for (const job of board.jobs) {
    const id = String(job.id).trim();
    if (postings.has(id)) return true;
    postings.add(id);
    if (regional && !job.regions && ('isListed' in job ? job.isListed : job.internal_job_id !== null)) return true;
  }
  return false;
}

export function snapshot(product: MonitorDefinition, input: unknown, extra: Sample[] = []) {
  if (!input || Array.isArray(input) || typeof input !== 'object' || !('samples' in input)) {
    throw new MonitorError(400, 'INVALID_MONITOR_INPUT');
  }
  const unique = new Map<string, Sample>();
  for (const s of [...parse(samples, input.samples), ...extra]) {
    const key = JSON.stringify(ordered({ ...s, observed_at: new Date(s.observed_at).toISOString() }));
    if (!unique.has(key)) unique.set(key, s);
  }
  if (unique.size > limits.max_samples) throw new MonitorError(400, 'SAMPLE_LIMIT');
  const rows = [...unique.values()];
  const raw = { ...input, samples: rows };
  const json = JSON.stringify(raw);
  if (Buffer.byteLength(json) > limits.max_input_bytes) throw new MonitorError(413, 'SNAPSHOT_TOO_LARGE');
  parse(product.schema, raw);
  const times = rows.map(s => Date.parse(s.observed_at));
  return {
    json, count: rows.length, first: Math.min(...times), last: Math.max(...times),
    complete: !rows.some(incomplete),
  };
}
