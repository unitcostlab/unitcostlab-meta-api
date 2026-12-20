// One foreground run. The first observation is printable and reusable
// immediately. No scheduler, retained shop records or automatic retries.
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { ShopifyDecisionSchema } from '../../core/decision-schemas.js';
import { normalizePublicDomain, readBoundedText } from '../../core/safe-http.js';
import { ShopifyCatalogDiffInputSchema, type ShopifyCatalogDiffOutput } from './schema.js';
import { observeStorefront, type StorefrontNetwork } from './storefront-observation.js';
import { ObservationError } from './storefront-identity.js';

const plan = z.strictObject({
  store_domain: z.string().max(253).refine(v => normalizePublicDomain(v) === v),
  interval_minutes: z.number().int().min(2).max(10_080),
  authorized_public_reads: z.literal(true),
});
type Capture = Awaited<ReturnType<typeof observeStorefront>>['snapshot'];
type Options = StorefrontNetwork & {
  apiKey: string;
  waitUntil?: (epoch: number) => Promise<void>;
  onBaseline?: (first: Capture) => void;
  send?: (url: string, init: RequestInit) => Promise<Response>;
};

export async function compareShopifyPeriod(value: unknown, options: Options) {
  const input = plan.safeParse(value);
  if (!input.success || !options.apiKey?.trim()) throw new ObservationError('REQUIRE_AUTHORIZED_PLAN_AND_API_KEY');
  const { store_domain, interval_minutes } = input.data;
  const capture = () => observeStorefront(store_domain, options).catch(e => {
    throw e instanceof ObservationError ? e : new ObservationError('STOREFRONT_READ_FAILED');
  });
  const before = await capture();
  if (!before.identities.size) throw new ObservationError('EMPTY_BASELINE');
  options.onBaseline?.(structuredClone(before.snapshot));
  const a = before.snapshot.current_context;
  const target = Date.parse(a.captured_at) + interval_minutes * 60_000;
  if (options.waitUntil) await options.waitUntil(target);
  else await wait(Math.max(0, target - Date.now()));
  if (Date.now() < target || Date.now() > target + 60_000) throw new ObservationError('MISSED_OBSERVATION_WINDOW');
  const after = await capture();
  const b = after.snapshot.current_context;
  if (Date.parse(b.captured_at) < target || Date.parse(b.captured_at) > target + 60_000) {
    throw new ObservationError('MISSED_OBSERVATION_WINDOW');
  }
  if (a.shop !== b.shop || a.market !== b.market || a.currency !== b.currency) {
    throw new ObservationError('STORE_MARKET_OR_CURRENCY_CHANGED');
  }
  let missing = false;
  for (const [id, key] of before.identities) {
    const current = after.identities.get(id);
    if (!current) missing = true;
    else if (key !== current) throw new ObservationError('VARIANT_CHANGED_PRODUCT_OR_OPTIONS');
  }
  const request = {
    store_domain, baseline_products: before.snapshot.compact_current_snapshot, baseline_context: a,
    current_products: after.snapshot.compact_current_snapshot, current_context: b,
    price_change_threshold_pct: 0, ...(missing && { verify_missing: true }),
  };
  const body = JSON.stringify(request);
  if (Buffer.byteLength(body) > 128 * 1024 || !ShopifyCatalogDiffInputSchema.safeParse(request).success) {
    throw new ObservationError('NONCOMPARABLE_CAPTURES');
  }
  // Only this fixed destination receives the API key. A failed, ambiguous
  // submission must be reconciled by request ID before any further spend.
  const request_id = 'shopify-' + createHash('sha256').update(body).digest('hex');
  const send = options.send ?? fetch;
  try {
    const response = await send('https://api.unitcostlab.com/v1/shopify-catalog-diff', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), body,
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': request_id, Authorization: 'Bearer ' + options.apiKey },
    });
    const result = await readBoundedText(response, 8192);
    if (response.status !== 200 || result.truncated || response.headers.get('x-credits-charged') !== '5' ||
        response.headers.get('x-upstream-cost-usd') !== '0.000000') throw new Error();
    const report = JSON.parse(result.text) as ShopifyCatalogDiffOutput;
    if (!ShopifyDecisionSchema.safeParse(report).success || !isDeepStrictEqual(report.current_context, b) ||
        report.meta.mode !== 'SNAPSHOT_DIFF' || report.meta.store_domain !== store_domain ||
        report.summary.removed_products_count || report.summary.removed_variants_count ||
        (missing && !report.coverage.direct_check)) throw new Error();
    return { request_id, credits: 5, baseline: before.snapshot, current: after.snapshot, report };
  } catch {
    throw new ObservationError('RECONCILE_BEFORE_RETRY_' + request_id);
  }
}

async function main() {
  const [action, store_domain, minutes, ...extra] = process.argv.slice(2);
  if (action !== '--collect-and-compare' || extra.length) throw new ObservationError('EXPECTED_OPERATION_DOMAIN_AND_MINUTES');
  const { baseline: _, ...result } = await compareShopifyPeriod({
    store_domain, interval_minutes: Number(minutes), authorized_public_reads: true,
  }, {
    apiKey: process.env.UNITCOSTLAB_API_KEY?.trim() ?? '',
    onBaseline: baseline => console.log(JSON.stringify({ baseline })),
  });
  console.log(JSON.stringify(result));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => {
    console.error(JSON.stringify({ error: e instanceof ObservationError ? e.message : 'PERIOD_UNAVAILABLE' }));
    process.exitCode = 1;
  });
}
