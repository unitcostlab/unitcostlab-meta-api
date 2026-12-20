import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { z } from 'zod';
import { createAppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { purchasePresets } from '../src/products/purchase-presets.js';
import { wholesale } from '../src/products/wave1/wholesale.js';
import { returns } from '../src/products/wave1/returns.js';
import { citation } from '../src/products/wave1/citation.js';
import { reviews } from '../src/products/wave1/reviews.js';
import { kyb } from '../src/products/wave1/kyb.js';
import { apps, gaps } from '../src/products/wave23/research.js';
import { channels } from '../src/products/wave23/commerce.js';

const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
after(() => runtime.close());

async function run<I extends z.ZodTypeAny, O extends z.AnyZodObject>(
  product: ReturnType<typeof defineProduct<I, O>>, slug: string,
): Promise<z.output<O>> {
  const preset = purchasePresets[product.index]?.find(p => p.taskSlug === slug);
  assert.ok(preset?.payload, slug);
  const input = product.inputSchema.parse(JSON.parse(JSON.stringify(preset.payload)));
  assert.ok(!input.live, slug);
  const result = await product.execute(runtime, input);
  assert.equal(result.upstreamCostUsd, 0, slug);
  return product.outputSchema.parse(result.output);
}

test('two standalone, channel-safe tasks per product without new roadmap IDs', () => {
  assert.deepEqual(Object.keys(purchasePresets), ['21', '22', '23', '24', '25', '26', '27', '28']);
  const slugs = new Set<string>();
  for (const pair of Object.values(purchasePresets)) {
    assert.equal(pair.length, 2);
    for (const preset of pair) {
      const slug = preset.taskSlug;
      assert.match(slug, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
      assert.ok(!slug.startsWith('ucl-') && slug.length <= 56 && !slugs.has(slug), slug);
      slugs.add(slug);
      assert.ok(!('id' in preset) && !('inputOverride' in preset), slug);
      assert.ok(preset.title.trim() && preset.summary.trim() && preset.searchIntentQuery.trim(), slug);
      assert.doesNotMatch(JSON.stringify(preset), /\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_/i);
    }
  }
});

test('#21 the display reserve leaves a profitable run below the 25% target', async () => {
  const out = await run(wholesale, 'licensed-deck-display-sample-margin');
  const tier = out.tiers[0]!;
  assert.equal(tier.verdict, 'BELOW_TARGET');
  assert.equal(tier.break_even_units, 56);
  assert.equal(tier.profit_if_all_sellable_sold_usd, 240);
  assert.equal(tier.max_purchase_unit_usd, 3.6);
  assert.ok(tier.max_purchase_unit_usd < tier.purchase_usd / tier.moq);
});

test('#21 single-pack handling consumes the net sale even before inventory costs', async () => {
  const out = await run(wholesale, 'refill-pack-standalone-fulfillment-loss');
  const tier = out.tiers[0]!;
  assert.equal(tier.verdict, 'LOSS_EVEN_AT_SELLOUT');
  assert.equal(tier.break_even_units, null);
  assert.equal(tier.max_purchase_unit_usd, null);
  assert.equal(tier.profit_if_all_sellable_sold_usd, -117);
  assert.ok(tier.profit_if_all_sellable_sold_usd < -tier.landed_usd);
});

test('#22 identical quantities trigger different actions under the two listing versions', async () => {
  const out = await run(returns, 'pack-count-returns-across-listing-revisions');
  assert.deepEqual(out.tickets.map(t => [t.batch, t.route, t.reason]), [
    ['spring-run', 'INSPECT_BATCH', 'BROKEN_PROMISE'],
    ['summer-run', 'REWRITE_LISTING', 'UNSTATED_OR_MISUNDERSTOOD_SPEC'],
  ]);
});

test('#22 a bare tag and a leak on another run cannot corroborate a batch fault', async () => {
  const out = await run(returns, 'flask-leak-reports-across-separate-lots');
  assert.deepEqual(out.tickets.map(t => [t.batch, t.verified_reports, t.route, t.reason]), [
    ['run-a', 1, 'REVIEW', 'INSUFFICIENT_EVIDENCE'],
    ['run-b', 1, 'REVIEW', 'INSUFFICIENT_EVIDENCE'],
  ]);
});

test('#23 an expression of concern takes precedence over a correction', async () => {
  const out = await run(citation, 'journal-corrections-and-editorial-concerns');
  assert.equal(out.mode, 'SNAPSHOT');
  assert.deepEqual(out.citations.map(c => [c.doi, c.verdict]), [
    ['10.1234/demo-figure', 'CHECK_UPDATE'], ['10.1234/demo-analysis', 'CONCERN'],
  ]);
});

test('#23 a missing record plus an outage leaves one unresolved DOI after deduplication', async () => {
  const out = await run(citation, 'bibliography-missing-registry-retry-list');
  assert.equal(out.duplicate_dois, 1);
  assert.deepEqual(out.citations.map(c => [c.doi, c.verdict]), [
    ['10.1234/demo-survey', 'UNVERIFIED'], ['10.1234/demo-index', 'NO_FLAG_SEEN'],
  ]);
});

test('#24 exclude the mismatched location and keep dryer inspections local', async () => {
  const out = await run(reviews, 'laundry-chain-review-branch-identity-check');
  assert.deepEqual(out.branches.map(b => [b.place_id, b.verdict, b.repeated_issues]), [
    ['hill', 'INSPECT_RECENT_REVIEWS', ['cold_dryer']],
    ['lake', 'INSPECT_RECENT_REVIEWS', ['cold_dryer']],
    ['park', 'IDENTITY_MISMATCH', []],
  ]);
  assert.deepEqual(out.chain_issues, []);
});

test('#24 an expired menu price cannot be used to allege an overcharge', async () => {
  const out = await run(reviews, 'seasonal-menu-retirement-receipt-check');
  const branch = out.branches[0]!;
  assert.equal(branch.verdict, 'INSUFFICIENT_SAMPLE');
  assert.deepEqual(branch.menu_checks.map(c => [c.review_id, c.verdict, c.difference_minor]), [
    ['later-sale', 'UNAVAILABLE_ITEM', null], ['prior-sale', 'MATCH', 0],
  ]);
});

// Replay the local lists at their recorded sync time. The production freshness check still runs.
test('#25 two exact company names leave the entity unassigned', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(runtime.sanctionsStore.syncedAt) });
  const out = await run(kyb, 'vendor-merge-identical-company-names');
  assert.equal(out.mode, 'SNAPSHOT');
  assert.equal(out.verdict, 'REVIEW');
  assert.equal(out.lei_status, 'AMBIGUOUS');
  assert.equal(out.lei, null);
  assert.equal(out.legal_name, null);
  assert.deepEqual(out.review_reasons, ['LEI_AMBIGUOUS']);
});

test('#25 a matching LEI cannot compensate for a different VAT holder', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(runtime.sanctionsStore.syncedAt) });
  const out = await run(kyb, 'invoice-vat-holder-conflicts-with-lei');
  assert.equal(out.verdict, 'REVIEW');
  assert.equal(out.lei_status, 'NAME_MATCH');
  assert.equal(out.vat_status, 'VALID_NAME_MISMATCH');
  assert.deepEqual(out.review_reasons, ['VAT_VALID_NAME_MISMATCH']);
  assert.deepEqual(out.sanctions.names_screened, ['Example Kilnware GmbH', 'Example Clayworks GmbH']);
});

test('#26 matching version labels cannot align different rollout IDs', async () => {
  const out = await run(apps, 'mobile-release-parity-during-staged-rollout');
  assert.equal(out.comparison, 'UNALIGNED_RELEASE');
  assert.deepEqual(out.stores.map(s => [s.same_version, s.low_star_pct, s.missing_features]), [[5, 0, null], [5, 80, null]]);
  assert.equal(out.gap_pp, null);
  assert.equal(out.higher_low_star_share, null);
});

test('#26 keep two crash reports but withhold the regional ranking', async () => {
  const out = await run(apps, 'regional-crash-sample-after-review-deduplication');
  assert.equal(out.comparison, 'INSUFFICIENT_REVIEWS');
  assert.deepEqual(out.stores.map(s => [s.store, s.same_version, s.complaints[0]!.count]), [['ios-US', 5, 0], ['ios-CA', 3, 2]]);
  assert.equal(out.gap_pp, null);
  assert.equal(out.higher_low_star_share, null);
});

test('#27 reuse only the guide covering the installed printer and firmware', async () => {
  const out = await run(gaps, 'printer-maintenance-guide-model-and-firmware-fit');
  assert.equal(out.verdict, 'ALREADY_COVERED');
  assert.deepEqual(out.first_hits, ['field-guide']);
  assert.deepEqual(out.second_hits, []);
  assert.deepEqual(out.excluded_ids, ['sibling', 'legacy']);
});

test('#27 a glossary and a German manual leave English instructions unconfirmed', async () => {
  const out = await run(gaps, 'scale-calibration-faq-translation-need');
  assert.equal(out.verdict, 'SAMPLED_GAP_REVIEW');
  assert.equal(out.unique_authors, 2);
  assert.deepEqual(out.first_hits, []);
  assert.deepEqual(out.second_hits, []);
  assert.deepEqual(out.excluded_ids, ['glossary', 'manual-de']);
});

test('#28 the dealer costs four dollars less at checkout and three more delivered', async () => {
  const out = await run(channels, 'pottery-clay-freight-reverses-price-gap');
  assert.equal(out.verdict, 'COMPARABLE');
  const offer = out.results?.[0];
  assert.ok(offer);
  assert.equal(offer.decision, 'MATCHED');
  assert.equal(offer.checkout_delta, -4);
  assert.equal(offer.delivered_delta, 3);
  assert.equal(offer.gap_pct, -10);
});

test('#28 incompatible, undersized and undated offers provide no usable price gap', async () => {
  const out = await run(channels, 'exact-fit-filter-reorder-deadline');
  assert.equal(out.verdict, 'NO_COMPARABLE_OFFER');
  assert.ok(out.results);
  assert.deepEqual(out.results.map(r => [r.seller, r.decision, r.checkout_delta, r.delivered_delta, r.gap_pct]), [
    ['Parts counter', 'OTHER_VARIANT', null, null, null],
    ['Supply house', 'DIFFERENT_MARKET_OR_PACK', null, null, null],
    ['Repair depot', 'CHECK_DEADLINE', null, null, null],
  ]);
});
