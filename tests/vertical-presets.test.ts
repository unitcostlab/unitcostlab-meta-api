import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { z } from 'zod';
import type { AppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { verticalPresets } from '../src/products/vertical-presets.js';
import { musicAudit, outdoor } from '../src/products/wave23/catalog-events.js';
import { collectibles } from '../src/products/wave23/collectibles.js';
import { customs, places } from '../src/products/wave23/commerce.js';
import { upgrades } from '../src/products/wave23/research.js';
import { foods, vehicles } from '../src/products/wave23/safety.js';
import { readiness } from '../src/products/wave23/site.js';
import { sourcing } from '../src/products/wave23/sourcing.js';
import { HtsStore } from '../src/tools/cn-us-landed-cost/hts-store.js';

const checked: string[] = [];

function decision<T extends ReturnType<typeof defineProduct>>(
  tool: T, slug: string, verify: (result: z.output<T['outputSchema']>) => void,
) {
  checked.push(slug);
  test('#' + tool.index + ' ' + slug, async t => {
    const preset = verticalPresets[tool.index]?.find(p => p.taskSlug === slug);
    assert.ok(preset?.payload);
    const input = tool.inputSchema.parse(preset.payload);
    if (tool.index === 32) {
      assert.equal(input.live, false);
      assert.ok(input.snapshot);
    }
    const htsStore = tool.index === 31 ? new HtsStore(':memory:') : undefined;
    if (htsStore) t.after(() => htsStore.close());
    const { output, upstreamCostUsd } = await tool.execute({ htsStore } as AppRuntime, input);
    assert.equal(upstreamCostUsd, 0);
    verify(output);
  });
}

decision(upgrades, 'isolate-release-candidate-regressions', out => {
  assert.equal(out.release, 'PRERELEASE');
  assert.equal(out.excluded, 1);
  assert.equal(out.docs_coverage_pct, 0);
  assert.deepEqual(out.blockers, [{ signature: 'worker import failed', sources: ['pilot-build'], documented: false }]);
});

decision(places, 'triage-missing-place-ids-in-branch-imports', out => {
  assert.deepEqual(out.new_rows, [0]);
  assert.deepEqual(out.review, [{ row: 1, reason: 'MISSING_ID' }]);
  assert.deepEqual(out.duplicates, [2]);
  assert.equal(out.avoided_usd, 0.018);
  assert.equal(out.net_savings_after_api_usd, -0.022);
});

decision(customs, 'request-missing-bill-of-lading-quote', out => {
  assert.equal(out.candidates[0]?.code, '9503.00.00.73');
  assert.equal(out.excluded_rows, 166);
  assert.deepEqual(out.queries, [
    { scope: 'broad', count: 180, units: null, estimated_usd: null, within_budget: null },
    { scope: 'narrow', count: 14, units: null, estimated_usd: null, within_budget: null },
  ]);
  assert.equal(out.purchase_made, false);
});

decision(customs, 'reopen-empty-shipment-search-within-row-budget', out => {
  assert.equal(out.candidates[0]?.code, '8504.40.95.10');
  assert.deepEqual(out.queries, [
    { scope: 'broad', count: 45, units: 45, estimated_usd: 3.15, within_budget: true },
    { scope: 'narrow', count: 0, units: 0, estimated_usd: 0, within_budget: true },
  ]);
  assert.equal(out.purchase_made, false);
});

decision(readiness, 'retry-truncated-robots-before-policy-changes', out => {
  assert.equal(out.source, 'SNAPSHOT');
  assert.deepEqual(out.root_access, [
    { bot: 'OAI-SearchBot', signal: 'UNKNOWN' }, { bot: 'GPTBot', signal: 'UNKNOWN' },
  ]);
  assert.deepEqual(out.review, ['robots/UNKNOWN']);
});

decision(readiness, 'check-storefront-migration-sitemap-and-json-ld', out => {
  assert.equal(out.source, 'SNAPSHOT');
  assert.deepEqual(out.root_access, [{ bot: 'OAI-SearchBot', signal: 'NO_ROOT_BLOCK_OBSERVED' }]);
  assert.deepEqual(out.json_ld_types, []);
  assert.equal(out.files.sitemap, 'REDIRECT');
  assert.equal(out.files.home_json_ld, 'INVALID_OR_EMPTY');
});

decision(collectibles, 'withhold-psa-nine-bid-on-mixed-card-sales', out => {
  assert.equal(out.verdict, 'REFUSE_THIN_CLEAN_COMPS');
  assert.equal(out.comps_audit?.sold_kept, 4);
  assert.equal(out.comps_audit?.ask_kept, 3);
  assert.deepEqual(out.comps_audit?.sold_rejection_reasons, {
    wrong_language_jp_or_asia: 1, grade_mismatch: 1, card_number_missing: 1,
  });
  assert.equal(out.pricing?.max_bid_ceiling_usd, null);
  assert.equal(out.pricing?.max_bid_ceiling_cny, null);
});

decision(collectibles, 'check-blind-box-case-recovery-after-chase-sale', out => {
  assert.equal(out.verdict, 'COST_RECOVERED');
  assert.deepEqual(out.box, { recovered_usd: 136.9, loss_if_unsold_usd: 0, minimum_each_usd: 0 });
});

decision(sourcing, 'check-licensed-restock-before-reordering-plush', out => {
  assert.ok(out.markets);
  assert.equal(out.markets[0]?.requests, 2);
  assert.equal(out.target_authors, 2);
  assert.equal(out.verdict, 'RESTOCK_SCHEDULED');
  assert.equal(out.window?.days_from_airing, 18);
});

decision(vehicles, 'verify-fleet-repair-receipt-before-return-to-service', out => {
  assert.equal(out.verdict, 'VERIFY_VIN_AND_RECEIPTS');
  assert.equal(out.model_campaign_count, 1);
  assert.deepEqual(out.verify_campaigns, [
    { id: 'demo-battery', severity: 'PARK_OUTSIDE_FIRE_RISK', receipt_supplied: true },
  ]);
});

decision(foods, 'correct-sesame-free-claim-on-another-lot', out => {
  assert.equal(out.verdict, 'REVIEW_LISTING');
  assert.deepEqual(out.listing_gaps, []);
  assert.deepEqual(out.conflicting_claims, ['sesame']);
  assert.deepEqual(out.notice_matches, [{ recall_number: 'DEMO-FOOD-7', status: 'Ongoing', signal: 'OTHER_LISTED_LOT' }]);
});

decision(foods, 'hold-food-recall-review-when-feed-is-missing', out => {
  assert.equal(out.verdict, 'RECALL_UNKNOWN');
  assert.deepEqual(out.listing_gaps, []);
  assert.deepEqual(out.conflicting_claims, []);
  assert.equal(out.recall_coverage, 'UNKNOWN');
});

decision(musicAudit, 'review-duplicate-track-ids-after-redelivery', out => {
  assert.equal(out.verdict, 'REVIEW_METADATA');
  assert.deepEqual(out.unconfirmed_platforms, []);
  assert.ok(out.results);
  assert.deepEqual(out.results.map(r => [r.track_id, r.state, r.flags]), [
    ['original', 'REVIEW', ['MULTIPLE_TRACK_IDS']], ['redelivery', 'REVIEW', ['MULTIPLE_TRACK_IDS']],
  ]);
});

decision(musicAudit, 'verify-radio-edit-delivery-beyond-title-matches', out => {
  assert.equal(out.verdict, 'INCOMPLETE_MATCH');
  assert.deepEqual(out.unconfirmed_platforms, ['Stream B']);
  assert.ok(out.results);
  assert.deepEqual(out.results.map(r => [r.track_id, r.state]), [
    ['edit-a', 'MATCH'], ['album-b', 'DIFFERENT_ISRC'], ['edit-b', 'TITLE_CANDIDATE'],
  ]);
});

decision(outdoor, 'check-heat-advisory-by-venue-zone', out => {
  assert.equal(out.verdict, 'REVIEW_ALERTS');
  assert.deepEqual(out.hits, [{ id: 'heat', event: 'Heat Advisory', severity: 'Moderate', match: 'ZONE' }]);
  assert.deepEqual(out.unresolved, []);
});

decision(outdoor, 'resolve-missing-venue-zone-before-race-start', out => {
  assert.equal(out.verdict, 'UNKNOWN');
  assert.deepEqual(out.hits, []);
  assert.deepEqual(out.unresolved, ['storm']);
});

test('each vertical preset has its own offline decision check and a distinct public task slug', () => {
  assert.deepEqual(Object.keys(verticalPresets).map(Number), [29, 30, 31, 32, 33, 34, 35, 36, 37, 38]);
  const presets = Object.values(verticalPresets).flat();
  const slugs = presets.map(p => p.taskSlug);
  assert.equal(presets.length, 16);
  assert.equal(new Set(slugs).size, 16);
  assert.deepEqual(slugs.sort(), checked.toSorted());
  for (const preset of presets) {
    assert.match(preset.taskSlug, /^(?!ucl-)[a-z]+(?:-[a-z]+)*$/);
    assert.ok(preset.taskSlug.length <= 56);
    assert.ok(preset.title.trim() && preset.summary.trim() && preset.searchIntentQuery.trim());
    assert.ok(!('id' in preset) && !('inputOverride' in preset));
    assert.doesNotMatch(JSON.stringify(preset), /\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_/i);
  }
});
