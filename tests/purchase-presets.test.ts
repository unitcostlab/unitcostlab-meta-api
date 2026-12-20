import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { z } from 'zod';
import { createAppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { purchasePresets } from '../src/products/purchase-presets.js';
import { citation } from '../src/products/wave1/citation.js';
import { kyb } from '../src/products/wave1/kyb.js';
import { apps } from '../src/products/wave23/research.js';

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
  assert.deepEqual(Object.keys(purchasePresets), ['23', '25', '26']);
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
