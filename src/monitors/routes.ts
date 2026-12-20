import type { Context, Env, Handler, Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CREDIT_UNIT_USD, LEDGER_UNIT_VERSION } from '../core/credits.js';
import type { AppRuntime } from '../core/runtime.js';
import { readBoundedText } from '../core/safe-http.js';
import {
  appendSchema, jobSchema, limits, MonitorError, parse, previewSchema, productBySlug,
} from './contracts.js';
import type { Delivery, MonitorStore } from './store.js';
import type { MonitorDefinition } from './types.js';

const root = '/v1/monitors';
const job = root + '/jobs/:jobId';
const empty = z.strictObject({});
const channel = 'stripe_credit';

// Source choices describe customer-side collection. No entry enables a paid
// fallback or changes the zero page and cost limits of the server.
const evidence: Record<string, { sources: string[]; check: string; local_imports: string[] }> = {
  B001: { sources: ['Cloro ChatGPT', 'Litescrape Google Search'], local_imports: ['cloro'],
    check: 'Match question, market and model across days. Split displayed citations from retrieved pages.' },
  B073: { sources: ['Google AI Overview or Cloro ChatGPT', 'Ahrefs Backlinks Stats'], local_imports: ['cloro'],
    check: 'Use dated live backlink totals. Test at least three questions across days on one answer surface.' },
  B009: { sources: ['Verified funding event', 'Greenhouse', 'Ashby'], local_imports: ['greenhouse'],
    check: 'Require the same employer, region and board before and after the event. Recheck new roles after 24 hours.' },
  B010: { sources: ['USAspending award', 'Greenhouse', 'Ashby'], local_imports: ['greenhouse'],
    check: 'Join by recipient UEI and place of performance. Use the signing date in the local time zone.' },
  B067: { sources: ['Original news', 'SEC EDGAR submissions'], local_imports: ['sec'],
    check: 'Match issuer CIK and event. Group copies by origin. Missing disclosure leaves the claim unverified.' },
  B046: { sources: ['Original news', 'SEC EDGAR submissions'], local_imports: ['sec'],
    check: 'Compare publication to the relevant acceptance time, preserving amendments and first-release clocks.' },
  B098: { sources: ['Issuer guidance', 'DefiLlama estimates', 'SEC EDGAR submissions'], local_imports: ['sec'],
    check: 'Capture estimates before release. Use issuer fiscal quarters and preserve the initial estimate.' },
  B016: { sources: ['Meta Ad Library', 'Linked comments'], local_imports: ['anyapi-meta'],
    check: 'Use the same page and complete inventories. Deduplicate creatives and match objections by verified ID.' },
  B091: { sources: ['Cloro Google Search text ads', 'Google Ads Transparency Center'], local_imports: ['cloro-ads'],
    check: 'Require explicit sponsored placements across windows. Library matches alone cannot prove a keyword sighting.' },
  B008: { sources: ['Capterra', 'First-person migration reports'], local_imports: ['anyapi-capterra'],
    check: 'Count explicit moves between the pair, collapse reposts and separate incentives from other cases.' },
  B036: { sources: ['EPO publication server', 'arXiv announcements', 'Patent indexes'],
    local_imports: ['litescrape-patents', 'serpapi-patents', 'anyapi-patents'],
    check: 'Verify each indexed lead and each document version against its original public date and feature location.' },
};

async function body(c: Context, optional = false): Promise<unknown> {
  if (Number(c.req.header('content-length')) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  const { text, truncated } = await readBoundedText(c.req.raw, limits.max_body_bytes);
  if (truncated) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  if (!text && optional) return {};
  try { return JSON.parse(text); } catch { throw new MonitorError(400, 'INVALID_JSON'); }
}

function catalog(monitors: MonitorDefinition[]) {
  return {
    brand: 'UnitCostLab', ledger_unit_version: LEDGER_UNIT_VERSION, credit_unit_usd: CREDIT_UNIT_USD,
    billing: 'Prepaid only. Pay per successful preview or first claim of each version.',
    source: 'authorized_deidentified_uploads_only', limits,
    job_schema: zodToJsonSchema(jobSchema.extend({ input: z.object({}).passthrough() }), { target: 'jsonSchema7' }),
    report_modes: {
      all_updates: 'Default. Issue a version for each analyzed batch of new samples.',
      changes_only: 'Issue a baseline, then new versions for changed findings or coverage transitions.',
    },
    products: monitors.map(({ slug, title, audience, description, credits, schema, scenarios }) => ({
      slug, title, audience, description, credits, price_usd: Number((credits * CREDIT_UNIT_USD).toFixed(2)),
      evidence: Object.fromEntries(scenarios.map(({ id }) => [id, evidence[id]])),
      schema: zodToJsonSchema(schema, { $refStrategy: 'none', target: 'jsonSchema7' }), scenarios,
    })),
  };
}

export function registerMonitorRoutes<E extends Env>(
  app: Hono<E>, runtime: Pick<AppRuntime, 'creditLedger' | 'recordMetric'>, rateLimitGuard: MiddlewareHandler<E>,
): void {
  let discovery: ReturnType<typeof catalog> | undefined;
  app.get(root, rateLimitGuard, async c => {
    discovery ??= catalog((await import('./registry.js')).monitors);
    return c.json(discovery);
  });

  type Request = {
    c: Context<E>; store: MonitorStore; keyHash: string; id: string; monitors: MonitorDefinition[];
    deliver: (value: Delivery) => Response;
  };
  function authorized(handle: (request: Request) => Response | Promise<Response>): Handler<E> {
    return async c => {
      let tool: string | undefined;
      try {
        const key = /^Bearer\s+(ama_live_\S+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
        if (!key) throw new MonitorError(401, 'AUTH_REQUIRED');
        const account = runtime.creditLedger.getBalanceByRawKey(key);
        if (!account.exists) throw new MonitorError(401, 'INVALID_API_KEY');
        const [{ MonitorStore }, { monitors }] = await Promise.all([import('./store.js'), import('./registry.js')]);
        const store = runtime.creditLedger.getMonitorStore(MonitorStore);
        const deliver = (data: Delivery) => {
          tool = data.product;
          return c.json({ ...data, charged: data.credits_charged > 0, ledger_unit_version: LEDGER_UNIT_VERSION }, 200, {
            'X-Credits-Charged': String(data.credits_charged),
            'X-Credits-Remaining': String(data.credits_remaining),
          });
        };
        const res = await handle({ c, store, id: c.req.param('jobId')!, keyHash: account.keyHash, monitors, deliver });
        runtime.recordMetric({ status: res.status, tool, channel, charged: Number(res.headers.get('X-Credits-Charged')) > 0 });
        return res;
      } catch (error) {
        const problem = error instanceof MonitorError ? error : new MonitorError(503, 'MONITOR_UNAVAILABLE');
        runtime.recordMetric({ status: problem.status, tool, channel, charged: false });
        return c.json({ error: problem.message, ...problem.detail, charged: false }, problem.status);
      }
    };
  }

  app.post(root + '/preview', rateLimitGuard, authorized(async ({ c, store, keyHash, monitors, deliver }) => {
    const spec = parse(previewSchema, await body(c));
    const key = c.req.header('idempotency-key')?.trim();
    if (key !== undefined && !/^[!-~]{1,128}$/.test(key)) throw new MonitorError(400, 'INVALID_IDEMPOTENCY_KEY');
    return store.preview(keyHash, productBySlug(monitors, spec.product), spec.input, key, deliver);
  }));
  app.post(root + '/jobs', rateLimitGuard, authorized(async ({ c, store, keyHash, monitors }) => {
    const spec = parse(jobSchema, await body(c));
    return c.json(store.create(keyHash, productBySlug(monitors, spec.product), spec), 201);
  }));
  app.get(root + '/jobs', rateLimitGuard, authorized(({ c, store, keyHash }) => c.json({ jobs: store.list(keyHash) })));
  app.get(job, rateLimitGuard, authorized(({ c, store, keyHash, id }) => c.json(store.status(keyHash, id))));
  app.post(job + '/samples', rateLimitGuard, authorized(async ({ c, store, keyHash, id, monitors }) => {
    const { samples } = parse(appendSchema, await body(c));
    return c.json(store.append(keyHash, id, samples, monitors));
  }));
  for (const action of ['pause', 'resume']) {
    app.post(job + '/' + action, rateLimitGuard, authorized(async ({ c, store, keyHash, id }) => {
      parse(empty, await body(c, true));
      return c.json(store.setPaused(keyHash, id, action === 'pause'));
    }));
  }
  app.delete(job, rateLimitGuard, authorized(async ({ c, store, keyHash, id }) => {
    parse(empty, await body(c, true));
    store.remove(keyHash, id);
    return c.json({ job_id: id, deleted: true });
  }));
  app.post(job + '/reports/:version/claim', rateLimitGuard, authorized(async ({ c, store, keyHash, id, deliver }) => {
    parse(empty, await body(c, true));
    const version = parse(z.string().regex(/^[1-9]\d?$/), c.req.param('version'));
    return store.claim(keyHash, id, Number(version), deliver);
  }));
}
