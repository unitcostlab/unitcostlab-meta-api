import { compactProduct } from './snapshot.js';
import { adminAvailability, merchantActions } from './merchant-check.js';
import { orderComparisons } from './order-baseline.js';
import type {
  CatalogEvents, NormalizedProduct, NormalizedVariant, ShopifyCatalogDiffInput, ShopifyCatalogDiffOutput,
} from './schema.js';

export { defaultShopifyCatalogFetcher, normalizeProductList, type ShopifyCatalogFetcher, type LiveShopifyCatalogResult } from './snapshot.js';

const round2 = (n: number) => Math.round(n * 100) / 100;
const ticks = (price: number) => Math.round(price * 10_000);
const amount = (units: number) => units / 10_000;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), 'utf8');

function discount(v: NormalizedVariant) {
  return v.compare_at_price && v.compare_at_price > v.price
    ? round2((v.compare_at_price - v.price) * 100 / v.compare_at_price) : 0;
}

// Reserve exact ID matches first, even if a different product took an old handle.
// A fallback must be unique on both sides and can never override two conflicting IDs.
function pair<T>(
  before: T[], after: T[], id: (row: T) => string | undefined, fallback: (row: T) => string,
) {
  const byId = new Map<string, T>();
  const unique = new Map<string, T | null>();
  for (const row of before) {
    const stable = id(row);
    if (stable !== undefined) byId.set(stable, row);
    const key = fallback(row);
    unique.set(key, unique.has(key) ? null : row);
  }

  const matched = new Map<T, T>();
  const used = new Set<T>();
  const counts = new Map<string, number>();
  for (const row of after) {
    const key = fallback(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const stable = id(row);
    const prior = stable === undefined ? undefined : byId.get(stable);
    if (prior) {
      matched.set(row, prior);
      used.add(prior);
    }
  }
  let weak = 0;
  for (const row of after) {
    if (matched.has(row)) continue;
    const key = fallback(row);
    const prior = unique.get(key);
    if (!prior || used.has(prior) || counts.get(key) !== 1) continue;
    if (id(row) !== undefined && id(prior) !== undefined) continue;
    matched.set(row, prior);
    used.add(prior);
    weak++;
  }
  return { matched, weak, removed: before.filter((row) => !used.has(row)) };
}

const eventCaps = {
  price_changes: 20, availability_changes: 20, discount_changes: 15, handle_changes: 15,
  variant_changes: 20, new_products: 15, removed_products: 15,
} satisfies Record<keyof CatalogEvents, number>;

function emptyEvents(): CatalogEvents {
  return {
    new_products: [], removed_products: [], price_changes: [], discount_changes: [],
    availability_changes: [], handle_changes: [], variant_changes: [],
  };
}

function fitResponse(out: ShopifyCatalogDiffOutput, events: CatalogEvents, current: NormalizedProduct[], save: boolean) {
  // Summary counts always cover every input row. Reserve space for latency and updated counters.
  if (save) out.compact_current_snapshot = [];
  let remaining = (save ? 16_384 : 8_192) - bytes(out) - 96;
  const groups = Object.keys(eventCaps) as (keyof CatalogEvents)[];
  let pending = groups.reduce((sum, key) => sum + events[key].length, 0);
  if (out.compact_current_snapshot) {
    const leading = events.price_changes[0];
    const reserve = pending ? Math.max(1_800, leading ? bytes(leading) + 1 : 0) : 0;
    for (const p of current) {
      const snap = compactProduct(p);
      const cost = bytes(snap) + 1;
      if (cost > remaining - reserve) {
        out.coverage.snapshot_omitted_products++;
        out.current_context.complete = false;
        continue;
      }
      out.compact_current_snapshot.push(snap);
      remaining -= cost;
    }
  }
  // Round-robin avoids hiding all stock alerts behind a large set of price changes.
  for (let i = 0; i < 20 && pending; i++) {
    for (const group of groups) {
      const event = events[group][i];
      if (!event || i >= eventCaps[group]) continue;
      const cost = bytes(event) + 1;
      if (cost > remaining) continue;
      (out[group] as unknown[]).push(event);
      remaining -= cost;
      pending--;
    }
  }
  out.coverage.omitted_events = pending;
}

export function computeShopifyCatalogDiff(params: {
  input: ShopifyCatalogDiffInput;
  baseline: NormalizedProduct[] | null;
  current: NormalizedProduct[];
  mode: ShopifyCatalogDiffOutput['meta']['mode'];
  storeDomain: string | null;
  complete: boolean;
  direct?: ShopifyCatalogDiffOutput['coverage']['direct_check'];
}): ShopifyCatalogDiffOutput {
  const { input, baseline, current, mode, storeDomain, complete } = params;
  const adminNodes = input.admin_only ? input.merchant_check?.data.nodes : undefined;
  const live = mode.startsWith('LIVE_');
  const sameScope = !!input.store_domain || !!input.baseline_context?.store_domain === !!input.current_context?.store_domain;
  const sameTiming = live || !!input.baseline_context?.captured_at === !!input.current_context?.captured_at;
  const compare = !params.direct && !!baseline && complete && input.baseline_context?.complete === true && sameScope && sameTiming;
  const partial = !!params.direct || live || [input.baseline_context, input.current_context].some(c => c?.complete === false && !c.array_scope);
  const legacy = !compare && !partial && sameScope && sameTiming;
  const oldHandles = new Set(baseline?.map(p => p.handle));
  const newHandles = new Set(current.map(p => p.handle));
  const events = emptyEvents();
  const products = pair(baseline ?? [], current, p => p.id, p => p.handle);
  const coverage: ShopifyCatalogDiffOutput['coverage'] = {
    scope: live ? 'PUBLIC_STOREFRONT' : 'CALLER_SNAPSHOTS',
    comparable_assortment: compare,
    matched_variants: 0,
    fallback_product_matches: products.weak,
    fallback_variant_matches: 0,
    current_only_unconfirmed: 0,
    baseline_only_unconfirmed: 0,
    unknown_availability: 0,
    omitted_events: 0,
    snapshot_omitted_products: 0,
    ...(baseline && { absence_basis: input.channel_withdrawals?.size ? 'PUBLICATION_EVENTS_AND_ADMIN'
      : compare ? 'SNAPSHOTS_ONLY' : 'INSUFFICIENT_COVERAGE' }),
    ...(params.direct && { direct_check: params.direct }),
    ...(input.history && { history: input.history }),
    ...(input.publication_review && { publication_review: input.publication_review }),
    ...(adminNodes && { admin_current_only: true }),
    ...(input.prior_order && baseline && {
      order_comparison: orderComparisons(baseline, current, input.baseline_context!, params.direct),
    }),
  };
  const recheck = (p: NormalizedProduct, variant?: string) => {
    const list = coverage.recheck ??= [];
    if (list.length < 3) list.push({ product: p.id ?? p.handle, ...(variant && { variant }) });
  };
  let priceSum = 0, variantCount = 0, inStock = 0;
  let oldBasket = 0, newBasket = 0;
  let availablePairs = 0, beforeAvailable = 0, afterAvailable = 0;
  let allPricesObserved = true;
  for (const node of adminNodes ?? []) {
    const price = node.contextualPricing?.price;
    const available = adminAvailability(node);
    if (price && price.currencyCode === input.current_context?.currency) priceSum += ticks(Number(price.amount));
    else allPricesObserved = false;
    variantCount++;
    if (available === null) coverage.unknown_availability++;
    if (available) inStock++;
  }
  for (const cur of current) {
    let minPrice = Infinity;
    for (const v of cur.variants) {
      priceSum += ticks(v.price);
      variantCount++;
      minPrice = Math.min(minPrice, v.price);
      if (v.available === null) coverage.unknown_availability++;
      if (v.available) inStock++;
    }
    if (!baseline) continue;
    const prev = products.matched.get(cur);
    const { handle, title } = cur;
    if (!prev) {
      // A handle was positively reassigned. Keep legacy replacement events
      // separate from inferring absence just because an array ended.
      if (compare || legacy && oldHandles.has(handle)) events.new_products.push({ handle, title, min_price: minPrice, variant_count: cur.variants.length });
      if (!compare) coverage.current_only_unconfirmed++;
      continue;
    }
    if (!input.prior_order && cur.id && prev.handle !== handle) {
      events.handle_changes.push({ id: cur.id, old_handle: prev.handle, new_handle: handle });
    }
    const variants = pair(prev.variants, cur.variants,
      v => !v.identity || v.identity === 'id' ? v.key : undefined,
      v => v.sku ? `sku:${v.sku}` : `title:${v.title.toLowerCase()}`);
    coverage.fallback_variant_matches += variants.weak;
    const previousSkus = new Set(prev.variants.map(v => v.sku));
    const currentSkus = new Set(cur.variants.map(v => v.sku));
    for (const cv of cur.variants) {
      const pv = variants.matched.get(cv);
      const variant_key = cv.key;
      if (!pv) {
        if (compare || legacy && cv.sku && previousSkus.has(cv.sku)) events.variant_changes.push({ handle, variant_key, event: 'ADDED' });
        if (!compare) coverage.unconfirmed_variants = (coverage.unconfirmed_variants ?? 0) + 1;
        continue;
      }
      coverage.matched_variants++;
      const old = ticks(pv.price), next = ticks(cv.price);
      oldBasket += old;
      newBasket += next;
      if (pv.available === true && cv.available === true) {
        availablePairs++;
        beforeAvailable += old;
        afterAvailable += next;
      }
      const common = { handle, product_title: title, variant_key };
      const diff = next - old;
      const pct = old === 0 ? null : diff * 100 / old;
      if (diff && (pct === null || Math.abs(pct) >= input.price_change_threshold_pct)) {
        events.price_changes.push({
          ...common, old_price: pv.price, new_price: cv.price, delta_amount: amount(diff),
          delta_pct: pct === null ? null : round2(pct),
          direction: diff > 0 ? 'INCREASE' : 'CUT', was_available: pv.available, available: cv.available,
        });
      }
      const wasPromo = pv.compare_at_price !== null && pv.compare_at_price > pv.price;
      const isPromo = cv.compare_at_price !== null && cv.compare_at_price > cv.price;
      const refChanged = pv.compare_at_price !== cv.compare_at_price;
      if ((wasPromo || isPromo) && (diff || refChanged) && pv.referenceKnown !== false && cv.referenceKnown !== false) {
        events.discount_changes.push({
          ...common, old_compare_at: pv.compare_at_price, new_compare_at: cv.compare_at_price,
          new_price: cv.price, old_discount_pct: discount(pv), new_discount_pct: discount(cv),
          event: !wasPromo ? 'PROMO_STARTED' : !isPromo ? 'PROMO_ENDED' : 'PROMO_CHANGED',
          basis: !diff ? 'REFERENCE_ONLY' : refChanged ? 'PRICE_AND_REFERENCE' : 'PRICE_ONLY',
        });
      }
      if (pv.available !== null && cv.available !== null && pv.available !== cv.available) {
        events.availability_changes.push({ ...common, event: cv.available ? 'RESTOCK' : 'STOCKOUT' });
      }
    }
    for (const v of variants.removed) {
      if (compare || legacy && v.sku && currentSkus.has(v.sku)) events.variant_changes.push({ handle, variant_key: v.key, event: 'REMOVED' });
      if (!compare) {
        coverage.unconfirmed_variants = (coverage.unconfirmed_variants ?? 0) + 1;
        recheck(prev, v.key);
      }
    }
  }
  for (const product of products.removed) {
    const { handle, title } = product;
    // The channel removal is positively evidenced by a withdrawal event plus
    // a matching unpublished Admin revision. It is never inferred from absence.
    if (product.id && input.channel_withdrawals?.has(product.id)) {
      events.removed_products.push({ handle, title });
      continue;
    }
    if (compare || legacy && newHandles.has(handle)) events.removed_products.push({ handle, title });
    if (!compare) {
      coverage.baseline_only_unconfirmed++;
      if (input.prior_order) {
        for (const v of product.variants) recheck(product, v.key);
      } else recheck(product);
    }
  }

  // The alert in next_action must survive the detail cap even if unavailable
  // variants register larger price moves.
  const priority = (e: CatalogEvents['price_changes'][number]) =>
    e.available === true && e.direction === 'CUT' ? (e.was_available === true ? 2 : 1) : 0;
  events.price_changes.sort((a, b) => priority(b) - priority(a) || Math.abs(b.delta_pct ?? 0) - Math.abs(a.delta_pct ?? 0) ||
    Math.abs(b.delta_amount) - Math.abs(a.delta_amount) || a.handle.localeCompare(b.handle) ||
    a.variant_key.localeCompare(b.variant_key));
  const cuts = events.price_changes.filter(e => e.direction === 'CUT');
  const availableCuts = cuts.filter(e => e.available === true);
  const stockouts = events.availability_changes.filter(e => e.event === 'STOCKOUT').length;
  const added = events.variant_changes.filter(e => e.event === 'ADDED').length;
  const tracked = variantCount - coverage.unknown_availability;
  const changed = Object.values(events).some(list => list.length);
  const first = availableCuts[0];
  const actions = input.merchant_check ? merchantActions(input.merchant_check, baseline ?? [], current,
    input.baseline_context, input.current_context, compare, !!adminNodes) : undefined;
  const focus = actions?.find(a => a.action === 'HOLD_BELOW_FLOOR') ?? actions?.find(a => a.action === 'PAUSE_PROMOTION')
    ?? actions?.find(a => a.action === 'RECHECK');
  const sameSample = legacy && !coverage.baseline_only_unconfirmed && !coverage.current_only_unconfirmed &&
    !coverage.unconfirmed_variants && coverage.matched_variants > 0;
  const stale = input.current_context?.captured_at && Date.now() - Date.parse(input.current_context.captured_at) > 86_400_000;
  const out: ShopifyCatalogDiffOutput = {
    meta: {
      schema_version: '1.0', rules_version: '2026-shopify-catalog-diff-v2', mode,
      store_domain: storeDomain, cache_hit: false, latency_ms: 0,
    },
    verdict: adminNodes ? 'PARTIAL_COVERAGE' : !baseline ? 'BASELINE_READY' : !compare && !sameSample ? 'PARTIAL_COVERAGE' : changed ? 'CHANGES_DETECTED' : 'NO_CHANGES',
    ...(actions && { merchant_actions: actions }),
    next_action: !baseline && !adminNodes ? 'Save the snapshot and its context together for the next comparison.'
      : input.publication_review?.variant_counts.RECHECK ? 'Reconcile the flagged product revisions against a complete current Online Store Admin query. Hold changes on unresolved variants.'
      : input.channel_withdrawals?.size ? 'Pause Online Store promotion on confirmed withdrawn products. Recheck publication before resuming.'
      : input.publication_review?.variant_counts.REPUBLISHED ? 'Keep republished variants in monitoring. Verify their current base prices before restarting offers.'
      : input.publication_review ? 'Review the matched Online Store publication states and base prices. Other sales channels are outside this check.'
      : input.prior_order && params.direct?.status === 'RECOVERED' && params.direct.price === undefined
        ? `Variant ${params.direct.variant_id} is listed. Obtain its same-country offer and currency before comparing prices.`
      : params.direct?.status === 'RECOVERED' ? `Keep variant ${params.direct.variant_id} in monitoring. Its direct page still lists it. Recheck catalog coverage.`
      : params.direct?.status === 'NOT_VISIBLE_AT_URL' ? `Check the current handle for variant ${params.direct.variant_id}. This URL is unavailable in the requested market.`
      : input.prior_order && stale ? 'Refresh the catalog to compare with the order before acting on missing variants.'
      : input.prior_order && coverage.recheck?.length ? 'Verify missing order variants at their current same-country links before treating them as unavailable.'
      : input.prior_order ? 'Compare the original order unit price to the observed listing. Confirm discounts and final checkout terms before reordering.'
      : params.direct ? 'Obtain a same-market page with matching product and variant IDs. Do not assume delisting.'
      : focus?.action === 'HOLD_BELOW_FLOOR' ? `Hold the offer for variant ${focus.variant_id}. Raise by at least ${focus.raise_by_minor} ${focus.currency} minor units or reduce costs, then recheck.`
      : focus?.action === 'PAUSE_PROMOTION' ? `Pause promotion for variant ${focus.variant_id}. Confirm republication before restarting.`
      : focus?.action === 'RECHECK' ? `Recheck variant ${focus.variant_id}: ${focus.reason}. Hold promotion changes.`
      : adminNodes ? 'The checked price meets the supplied margin floor. Verify the live publication before spending. Prior price unknown.'
      : stale ? 'Refresh the current snapshot before acting on these historical observations.'
      : !compare && first ? `Review the observed cut on ${first.handle} (${first.variant_key}). Verify scope before changing listings.`
      : !compare ? 'Compare matched variants only. Supply complete same-market snapshots to confirm assortment changes.'
      : first ? `Review the in-stock price cut on ${first.handle} (${first.variant_key}) before repricing.`
      : stockouts ? 'Check storefront availability before acting on stockouts.'
      : changed ? 'Review catalog changes against the same market and selling conditions.'
      : 'Keep this baseline. No tracked change crossed the alert conditions.',
    current_context: {
      ...input.current_context,
      ...(storeDomain ? { store_domain: storeDomain } : {}),
      ...(live ? { captured_at: new Date().toISOString() } : {}),
      ...(input.prior_order && !input.current_products && { captured_at: params.direct?.checked_at }),
      ...(!live && input.current_context?.complete === undefined && { array_scope: 'UNKNOWN' as const }),
      complete: !params.direct && complete,
    },
    coverage,
    summary: {
      baseline_product_count: baseline?.length ?? 0, current_product_count: adminNodes
        ? new Set(adminNodes.map(node => node.product.id)).size : current.length,
      new_products_count: events.new_products.length, removed_products_count: events.removed_products.length,
      handle_changes_count: events.handle_changes.length, added_variants_count: added,
      removed_variants_count: events.variant_changes.length - added,
      price_increases_count: events.price_changes.length - cuts.length,
      price_cuts_count: cuts.length, in_stock_price_cuts_count: availableCuts.length,
      matched_basket_change_pct: oldBasket ? round2((newBasket - oldBasket) * 100 / oldBasket) : null,
      in_stock_basket: availablePairs ? {
        variants: availablePairs, before: amount(beforeAvailable), after: amount(afterAvailable),
        change_pct: beforeAvailable ? round2((afterAvailable - beforeAvailable) * 100 / beforeAvailable) : null,
      } : null,
      discount_changes_count: events.discount_changes.length, stockouts_count: stockouts,
      restocks_count: events.availability_changes.length - stockouts,
      current_avg_price: variantCount && allPricesObserved ? amount(Math.round(priceSum / variantCount)) : null,
      current_in_stock_variant_ratio_pct: tracked ? round2(inStock * 100 / tracked) : null,
    },
    ...emptyEvents(),
    disclaimer: adminNodes ? 'One supplied Admin observation. Previous prices and catalog changes are unknown. Offer checks use supplied fees and costs only. No public storefront check.'
      : input.publication_review ? 'Caller-supplied Online Store events and Admin observations. Only covered variants and shop base prices are compared. A channel withdrawal is not permanent deletion. Archive completeness and delivery authenticity require separate verification.'
      : input.prior_order ? 'Prior amounts are original order unit prices before discounts. Shipping country and presentment currency scope the comparison. Historical list prices, stock and catalog coverage are unknown. No permanent removal inferred.'
      : 'Storefront observations only. Assumes the same market and currency. Availability does not establish inventory units or sales. Absence never establishes permanent deletion.',
  };
  fitResponse(out, events, current, !adminNodes && (input.include_compact_snapshot || !baseline));
  return out;
}
