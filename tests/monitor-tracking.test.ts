import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ads } from '../src/monitors/ads.js';
import { churn } from '../src/monitors/churn.js';
import { patents } from '../src/monitors/patents.js';
import type { MonitorDefinition } from '../src/monitors/types.js';

function run(monitor: MonitorDefinition, raw: unknown) {
  const input = monitor.schema.parse(raw);
  const before = structuredClone(input);
  const output = monitor.analyze(input);
  assert.deepEqual(input, before);
  const encoded = JSON.stringify(output);
  assert.deepEqual(JSON.parse(encoded), output);
  assert.ok(Buffer.byteLength(encoded) <= 3072);
  return output;
}

const early = '2026-06-01T09:00:00Z';
const later = '2026-06-02T09:00:00Z';
const latest = '2026-06-03T09:00:00Z';
const creative = { mode: 'creative', platform: 'meta', advertiser_id: 'page-1', region: 'US' };
const search = { mode: 'brand_search', keyword: 'loom', owned_domains: ['loom.example'], region: 'US' };
const first = { ad_id: 'a', video_id: 'v', angles: ['quality', 'price'] };
const base = { observed_at: early, complete: true, ads: [first] };

test('Async-4 to Async-6 have strict, bounded, timezone-aware, reproducible offline scenarios', () => {
  const monitors = [ads, churn, patents];
  assert.deepEqual(monitors.map(m => [m.slug, m.credits, m.scenarios.map(s => s.id)]), [
    ['competitor-ad-angle-tracker', 8, ['B016', 'B091']],
    ['saas-churn-trigger-digest', 8, ['B008']],
    ['patent-prior-art-timeline', 12, ['B036']],
  ]);
  for (const monitor of monitors) {
    for (const { input } of monitor.scenarios) {
      const { samples } = input;
      assert.ok(Array.isArray(samples) && samples.length > 1);
      assert.deepEqual(monitor.schema.parse(input), input);
      assert.deepEqual(run(monitor, input), run(monitor, { ...input, samples: samples.toReversed() }));
      const batch = Array.from({ length: 64 }, (_, i) => ({
        ...samples[0], observed_at: new Date(Date.parse(early) + i * 3_600_000).toISOString(),
      }));
      run(monitor, { ...input, samples: batch });
      assert.ok(!monitor.schema.safeParse({ ...input, extra: true }).success);
      for (const invalid of [[], [...batch, samples[0]], [{ ...samples[0], user: 'personal' }],
        ...['2026-06-01T09:00:00', '2026-02-30T10:00:00Z', '2026-06-01T09:00:00+28:00']
          .map(observed_at => [{ ...samples[0], observed_at }])]) {
        assert.ok(!monitor.schema.safeParse({ ...input, samples: invalid }).success, monitor.slug);
      }
    }
  }
});

test('B016 compares complete inventories and separates unlinked comments from missing feedback', () => {
  const result = run(ads, ads.scenarios[0]!.input);
  assert.equal(result.incomplete_samples, 1);
  assert.deepEqual(result.added_angles, { count: 2, items: ['bundle', 'two-day delivery'] });
  assert.deepEqual(result.removed_angles, { count: 1, items: ['free shipping'] });
  assert.deepEqual(result.linked_objections, { count: 1, items: [
    { ad_id: 'a', angles: ['two-day delivery'], objection: 'late arrival', comments: 1 },
  ] });
  assert.equal(result.unmatched_comments, 1);
  assert.deepEqual(result.ads_without_comments, { count: 1, items: ['b'] });
});

test('B016 needs explicit stop evidence, even if the latest page is empty', () => {
  const gap = { observed_at: later, complete: false, ads: [] };
  const missing = run(ads, { ...creative, samples: [gap] });
  assert.equal(missing.status, 'INSUFFICIENT_EVIDENCE');
  const partial = run(ads, { ...creative, samples: [gap, base] });
  assert.equal(partial.status, 'LAST_COMPLETE_ONLY');
  assert.equal(partial.removed_angles, null);
  assert.equal(partial.last_complete, early);
  const empty = run(ads, { ...creative, samples: [base, { ...gap, complete: true }] });
  assert.deepEqual(empty.changes, { first_observed: 0, confirmed_new: 0, reappeared: 0,
    creative_changed: 0, not_observed: 1, confirmed_stopped: 0 });
  const stopped = { ...base, observed_at: later, ads: [{ ...first, status: 'stopped' }] };
  assert.deepEqual(run(ads, { ...creative, samples: [base, stopped] }).changes,
    { ...empty.changes as object, not_observed: 0, confirmed_stopped: 1 });
  const active = { ...base, observed_at: latest, ads: [first, { ...first, ad_id: 'b', started_at: latest }] };
  assert.deepEqual(run(ads, { ...creative, samples: [active, stopped, base] }).changes,
    { ...empty.changes as object, not_observed: 0, reappeared: 1, confirmed_new: 1 });
});

test('B016 keeps product variants distinct and refuses ambiguous or contradictory comment links', () => {
  const page = 'https://shop.example/kits?sku=one';
  const copy = { ...first, landing_url: page };
  const linked = { comment_id: 'c', objection: 'cost', landing_url: page + '&utm_campaign=weekly' };
  const comments = [linked, linked, { ...linked, comment_id: 'd', video_id: 'other' },
    { comment_id: 'e', objection: 'unrelated' }, { comment_id: 'f', video_id: 'v', objection: 'ambiguous' }];
  const items = [copy, copy, { ...first, ad_id: 'b', landing_url: 'https://shop.example/kits?sku=two' }];
  const result = run(ads, { ...creative, samples: [{ ...base, ads: items, comments }] });
  assert.equal(result.active_ads, 2);
  assert.equal(result.unmatched_comments, 3);
  assert.deepEqual(result.linked_objections, { count: 1, items: [
    { ad_id: 'a', angles: first.angles, objection: 'cost', comments: 1 },
  ] });
  assert.ok(!ads.schema.safeParse({ ...creative, samples: [{ ...base, comments: [linked, { ...linked, ad_id: 'b' }] }] }).success);
});

test('B016 rejects conflicting duplicate ad IDs and treats angle tags as a set', () => {
  const conflict = { ...base, ads: [first, { ...first, status: 'stopped' }] };
  assert.ok(!ads.schema.safeParse({ ...creative, samples: [conflict] }).success);
  const same = { ...base, observed_at: later, ads: [{ ...first, angles: ['Price', 'quality', 'price'] }] };
  assert.deepEqual(run(ads, { ...creative, samples: [base, same] }).changes, {
    first_observed: 0, confirmed_new: 0, reappeared: 0, creative_changed: 0, not_observed: 0, confirmed_stopped: 0,
  });
});

test('B091 excludes owned, authorized and organic results and preserves a reviewable page', () => {
  const report = run(ads, ads.scenarios[1]!.input);
  assert.deepEqual(report.excluded, { incomplete_samples: 0, owned: 1, authorized: 3, organic: 1 });
  assert.deepEqual(report.repeated, { count: 1, items: [{
    domain: 'compare.example', advertiser_id: null, example_url: 'https://compare.example/loom',
    distinct_hours: 2, first_seen: '2026-05-01T09:00:00Z', last_seen: '2026-05-02T09:00:00Z',
  }] });
  assert.equal(report.single_window_count, 1);
});

test('B091 repeated pagination, timezone aliases, and partial results do not create repeated sightings', () => {
  const item = { placement: 'sponsored', landing_url: 'https://notloom.example/' };
  const sample = { observed_at: early, complete: true, results: [item, item] };
  const samples = [sample, { ...sample, observed_at: '2026-06-01T17:00:00+08:00' },
    { ...sample, observed_at: '2026-06-01T09:58:01Z' }, { ...sample, observed_at: later, complete: false }];
  const result = run(ads, { ...search, samples });
  assert.deepEqual(result.repeated, { count: 0, items: [] });
  assert.equal(result.single_window_count, 1);
  assert.equal(result.status, 'NO_REPEAT_OBSERVED');
  const applicant = { placement: 'sponsored', advertiser_id: 'id-42' };
  const two = [early, later].map(observed_at => ({ ...sample, observed_at, results: [applicant] }));
  assert.equal(run(ads, { ...search, samples: two }).status, 'REVIEW');
  assert.equal(run(ads, { ...search, samples: two, authorized_advertiser_ids: ['id-42'] }).status, 'NO_REPEAT_OBSERVED');
  for (const host of ['www.co.uk', 'co.uk', 'github.io', 'https://partner.example/path']) {
    assert.ok(!ads.schema.safeParse({ ...search, authorized_domains: [host], samples }).success, host);
  }
});

test('B008 separates reposts, complaints, intent and two opposite directions', () => {
  const result = run(churn, churn.scenarios[0]!.input);
  assert.equal(result.unique_cases, 4);
  assert.equal(result.repeat_reports, 1);
  assert.equal(result.reported_switches, 2);
  assert.deepEqual(result.excluded, { complaints_only: 1, considering: 1, incomplete_switches: 0, conflicting_paths: 0 });
  assert.ok(Array.isArray(result.paths));
  assert.deepEqual(result.paths.map(p => [p.from, p.to, p.triggers]), [
    ['board-a', 'board-b', [{ trigger: 'price', cases: 1 }]],
    ['board-b', 'board-a', [{ trigger: 'integration', cases: 1 }]],
  ]);
});

test('B008 only uses reasons attached to confirmed paths and withholds incomplete or conflicting moves', () => {
  const row = { case_id: '1', source: 'reddit', status: 'switched', from: 'A', to: 'B', triggers: ['price', 'price'] };
  const input = { products: ['a', 'b'], samples: [
    { observed_at: early, reports: [{ ...row, status: 'considering', triggers: ['support'] }, { ...row, case_id: '2' }] },
    { observed_at: later, reports: [row, { ...row, case_id: '2', from: 'B', to: 'A' },
      { ...row, case_id: '3', to: undefined }, { ...row, case_id: '4', to: 'a' }, { ...row, case_id: '5' }] },
  ] };
  const result = run(churn, input);
  assert.deepEqual(result.excluded, { complaints_only: 0, considering: 0, incomplete_switches: 2, conflicting_paths: 1 });
  assert.deepEqual(result.paths, [{ from: 'a', to: 'b', cases: 2, sources: ['reddit'],
    triggers: [{ trigger: 'price', cases: 2 }], example_case_ids: ['1', '5'] }]);
  assert.ok(!churn.schema.safeParse({ ...input, products: ['a', 'A'] }).success);
  assert.ok(!churn.schema.safeParse({ ...input, products: ['b', 'c'] }).success);
});

test('B036 selects the earliest public evidence per family, preprint and canonical article', () => {
  const result = run(patents, patents.scenarios[0]!.input);
  assert.equal(result.earliest_public_on, '2026-02-03');
  assert.equal(result.unique_disclosures, 3);
  assert.equal(result.repeated_documents, 1);
  assert.equal(result.additional_family_members_or_versions, 2);
  assert.deepEqual(result.timeline, [
    { kind: 'arxiv', reference: '2602.00001v1', published_on: '2026-02-03' },
    { kind: 'news', reference: 'https://press.example/story', published_on: '2026-02-21' },
    { kind: 'patent', family_id: 'F1', reference: 'EP1234567A1', priority_on: '2023-08-10',
      filed_on: '2024-08-09', published_on: '2026-03-01' },
  ]);
});

test('B036 never substitutes dates, including discovery, priority, filing, submission or update', () => {
  const doc = { kind: 'patent', publication_id: 'EP1234A1', priority_on: '2024-01-10', filed_on: '2025-01-09' };
  const records = [doc, { kind: 'arxiv', arxiv_id: '2502.12345', submitted_on: '2025-02-02' },
    { kind: 'news', url: 'https://press.example/story', updated_on: '2025-01-01' },
    { ...doc, published_on: '2026-07-01' }, { ...doc, published_on: '2025-02-01' }, { ...doc, published_on: '2025-03-01' }];
  const input = { topic: 'test', samples: [{ observed_at: early, records }] };
  const result = run(patents, input);
  assert.deepEqual(result.excluded, { undated_records: 3, future_records: 1, conflicting_documents: 1 });
  assert.equal(result.earliest_public_on, null);
  assert.deepEqual(result.timeline, []);
  for (const bad of [{ ...doc, published_on: '2026-02-29' }, { kind: 'news', url: 'file:///note' },
    { kind: 'arxiv', arxiv_id: '2502.12345', filed_on: '2025-03-01' }]) {
    assert.ok(!patents.schema.safeParse({ ...input, samples: [{ observed_at: early, records: [bad] }] }).success);
  }
});

test('B036 does not pick conflicting filing metadata by arrival order', () => {
  const doc = { kind: 'patent', publication_id: 'EP1234A1', family_id: 'f1',
    priority_on: '2024-01-01', filed_on: '2025-01-01', published_on: '2026-02-18' };
  for (const change of [{ priority_on: '2024-03-03' }, { filed_on: '2025-03-01' }, { family_id: 'f2' }]) {
    const samples = [{ observed_at: early, records: [doc] }, { observed_at: later, records: [{ ...doc, ...change }] }];
    const result = run(patents, { topic: 'test', samples });
    assert.deepEqual(result.timeline, []);
    assert.deepEqual(result.excluded, { undated_records: 0, future_records: 0, conflicting_documents: 1 });
    assert.deepEqual(result, run(patents, { topic: 'test', samples: samples.toReversed() }));
  }
});

test('B036 retains same-day independent documents and reports omitted entries in bounded output', () => {
  const records = Array.from({ length: 32 }, (_, i) => ({
    kind: 'news', url: 'https://press.example/story?id=' + i, published_on: '2026-02-15',
  }));
  const result = run(patents, { topic: 'test', samples: [{ observed_at: early, records }] });
  assert.equal(result.unique_disclosures, 32);
  assert.ok(Array.isArray(result.timeline) && result.timeline.length < records.length);
  assert.equal(result.omitted_later_entries, 32 - result.timeline.length);
});

test('B016 distinguishes an expanding claim from cloned ads, a returning angle and direct objections', () => {
  const page = 'https://store.example/kit';
  const ad = { ad_id: 'b', creative_id: 'asset2', angles: ['price', 'delivery'], landing_url: page, started_at: later };
  const sample = {
    observed_at: latest, complete: true, ads: [ad, { ...ad, ad_id: 'clone' }, first],
    comments: [
      { comment_id: 's1', objection: 'late', ad_id: 'b', posted_at: later },
      { comment_id: 's2', objection: 'unrelated', landing_url: page },
      { comment_id: 's3', objection: 'old', ad_id: 'b', posted_at: early },
      { comment_id: 's4', objection: 'future', ad_id: 'b', posted_at: '2026-06-04T00:00:00Z' },
    ],
  };
  const intermediate = { ...base, observed_at: later, ads: [{ ...first, angles: ['price'] }] };
  const result = run(ads, { ...creative, samples: [sample, base, intermediate] });
  assert.equal(result.action, 'REVIEW_NEW_CLAIM');
  assert.equal(result.active_ads, 3);
  assert.deepEqual(result.creative_counts_by_angle, { count: 3, items: [
    { angle: 'delivery', before: 0, now: 1, change: 'NEW' },
    { angle: 'price', before: 1, now: 2, change: 'EXPANDED' },
    { angle: 'quality', before: 0, now: 1, change: 'RETURNING' },
  ] });
  assert.deepEqual(result.comment_evidence, { direct: 1, landing_only: 0, ambiguous: 1, outside_window: 2, unlinked: 0 });
  const indirect = { ...sample, ads: [ad], comments: [{ comment_id: 'c', landing_url: page, objection: 'cost' }] };
  assert.equal(run(ads, { ...creative, samples: [base, indirect] }).action, 'COLLECT_FEEDBACK');
});

test('B016 respects start times, explicit stops across gaps and source changes', () => {
  const gap = { ...base, observed_at: later, ads: [] };
  const stop = { ...base, observed_at: latest, ads: [{ ...first, status: 'stopped' }] };
  const result = run(ads, { ...creative, samples: [base, gap, stop] });
  assert.deepEqual(result.changes, { first_observed: 0, confirmed_new: 0, reappeared: 0, creative_changed: 0,
    not_observed: 0, confirmed_stopped: 1 });
  assert.ok(!ads.schema.safeParse({ ...creative, samples: [{ ...base, scope_id: 'v1' }, { ...gap, scope_id: 'v2' }] }).success);
  assert.ok(!ads.schema.safeParse({ ...creative, samples: [{ ...base, ads: [{ ...first, started_at: later }] }] }).success);
});

test('B091 does not pool independent sellers on one marketplace or anonymous sightings', () => {
  const sample = (observed_at: string, advertiser_id?: string) => ({
    observed_at, complete: true, results: [{ placement: 'sponsored', advertiser_id, landing_url: 'https://market.example/a' }],
  });
  const result = run(ads, { ...search, samples: [sample(early, 'a'), sample(later, 'b'), sample(latest)] });
  assert.deepEqual(result.repeated, { count: 0, items: [] });
  assert.equal(result.single_window_count, 3);
  const one = sample('2026-06-01T09:59:59Z', 'a');
  const two = sample('2026-06-01T10:00:01Z', 'a');
  const near = run(ads, { ...search, samples: [one, two] });
  assert.equal(near.action, 'RESAMPLE_SPONSORED');
  assert.deepEqual(near.coverage, { complete_utc_days: 1, complete_utc_hours: 2, spanning_24h: 0, lead_days_seen: 1 });
  const persistent = run(ads, { ...search, samples: [sample(latest, 'a'), two, one] });
  assert.equal(persistent.action, 'CHECK_PARTNER');
  assert.deepEqual(persistent.coverage, { complete_utc_days: 2, complete_utc_hours: 3, spanning_24h: 1, lead_days_seen: 2 });
  assert.ok(!ads.schema.safeParse({ ...search, samples: [{ ...one, scope_id: 'mobile' }, { ...two, scope_id: 'desktop' }] }).success);
});

test('B091 rejects Google transparency pages, redirect wrappers and signed links as destination evidence', () => {
  for (const landing_url of ['https://www.google.com/aclk?id=1', 'https://adstransparency.google.com/advertiser/a',
    'https://www.googleadservices.com/pagead/aclk', 'https://example.com/?X-Amz-Signature=abc', 'https://example.com/?token=test']) {
    assert.ok(!ads.schema.safeParse({ ...search, samples: [{
      observed_at: early, complete: true, results: [{ placement: 'sponsored', landing_url }],
    }] }).success, landing_url);
  }
});

test('B091 accepts selected Cloro text ad fields and binds the observed slot to a matching destination', () => {
  // cloro.com/docs/api-reference/endpoint/google/sponsored-ads, result.ads[].
  const row = { type: 'RESULT', position: 1, blockPosition: 'top', page: 1,
    url: 'https://www.acmeshoes.com/running', domain: 'acmeshoes.com' };
  const input = (ad: object) => ({ ...search, samples: [early, later].map(observed_at =>
    ({ observed_at, complete: true, scope_id: 'US-desktop-cloro', results: [ad] })) });
  const result = run(ads, input(row));
  assert.deepEqual(result.repeated, { count: 1, items: [{
    domain: row.domain, advertiser_id: null, example_url: 'https://acmeshoes.com/running',
    first_seen: early, last_seen: later, distinct_hours: 2,
    example_slot: { position: 1, blockPosition: 'top', page: 1 },
  }] });
  assert.equal(run(ads, { ...input(row), authorized_domains: [row.domain] }).status, 'NO_REPEAT_OBSERVED');
  for (const change of [{ type: 'SHOPPING_CARD' }, { domain: 'shoes.com' }, { page: 0 },
    { url: 'https://www.google.com/aclk?sa=L', domain: 'google.com' }, { type: 'ORGANIC' }]) {
    assert.ok(!ads.schema.safeParse(input({ ...row, ...change })).success);
  }
});

test('B008 ingests projected review fields and discounts incentives, transitive copies and shortlists', () => {
  const move = { source: 'reddit', case_id: 'r', from: 'a', to: 'b', status: 'switched', triggers: ['price'] };
  const projected = { source: 'capterra', product: 'b', switchedFrom: [{ slug: 'a' }], reason_tags: ['price'] };
  const samples = [
    { observed_at: early, reports: [move, { ...move, case_id: 'copy', origin_id: 'r', source: 'hacker_news' }] },
    { observed_at: later, reviews: [
      { ...projected, id: '01', origin_id: 'copy', incentivized: true },
      { ...projected, id: '02' },
      { id: '04', source: 'capterra', product: 'b', alternativesConsidered: [{ slug: 'a' }], reason_tags: ['support'] },
      { ...projected, id: '05', switchedFrom: [{ slug: 'outside' }] },
    ], reports: [{ ...move, case_id: '03' }, { ...move, case_id: 'pending', status: 'considering' }] },
  ];
  const result = run(churn, { products: ['a', 'b'], samples });
  assert.deepEqual(result, run(churn, { products: ['a', 'b'], samples: samples.toReversed() }));
  assert.equal(result.reported_switches, 3);
  assert.equal(result.incentivized_switches, 1);
  assert.equal(result.reviews_without_pair, 2);
  assert.equal(result.repeat_reports, 2);
  assert.equal(result.action, 'TEST_MIGRATION_MESSAGE');
  assert.deepEqual(result.top_reason_examples, [
    { source: 'capterra', case_id: 'capterra.02' }, { source: 'reddit', case_id: '03' },
  ]);
  assert.deepEqual(result.priorities, [{
    from: 'a', to: 'b', trigger: 'price', unflagged_cases: 2, incentivized_cases: 1, single_source_channels: 2,
    reverse_cases: 0, open_intent_cases: 1, evidence: 'REPEATED',
  }]);
  assert.ok(!churn.schema.safeParse({ products: ['a', 'b'], samples: [{
    observed_at: early, reviews: [{ ...projected, id: '06', author: 'excess field' }],
  }] }).success);
});

test('B008 keeps examples specific to the leading reason and separates flagged reverse moves', () => {
  const move = { from: 'a', to: 'b', status: 'switched', source: 'reddit', triggers: ['price'] };
  const reports = [
    { ...move, case_id: '1', triggers: ['support'] }, { ...move, case_id: '2' },
    { ...move, case_id: '3', source: 'hacker_news' },
    ...['4', '5'].map(case_id => ({ ...move, case_id, from: 'b', to: 'a', incentivized: true })),
  ];
  const result = run(churn, { products: ['a', 'b'], samples: [{ observed_at: early, reports }] });
  assert.equal(result.action, 'TEST_MIGRATION_MESSAGE');
  assert.equal(result.top_reason_reverse_incentivized, 2);
  assert.deepEqual(result.top_reason_examples, [
    { source: 'hacker_news', case_id: '3' }, { source: 'reddit', case_id: '2' },
  ]);
});

test('B008 a cross-post cannot displace the original channel or add a new trigger to an original account', () => {
  const original = { case_id: 'r', status: 'switched', source: 'reddit', from: 'a', to: 'b', triggers: ['price'] };
  const reports = [original, { ...original, case_id: 'c', source: 'capterra' }];
  const before = { observed_at: early, reports };
  const after = { observed_at: later, reports: [
    { ...original, case_id: 'copy', origin_id: 'r', source: 'hacker_news', triggers: ['price', 'support'] },
  ] };
  const baseline = run(churn, { products: ['a', 'b'], samples: [before] });
  assert.equal(baseline.action, 'TEST_MIGRATION_MESSAGE');
  const updated = run(churn, { products: ['a', 'b'], samples: [after, before] });
  assert.deepEqual(updated, { ...baseline, repeat_reports: 1, as_of: new Date(later).toISOString() });
});

test('B008 requires independent corroboration and compares the reverse path before prioritizing', () => {
  const item = { source: 'capterra', id: '01', product: 'b', switchedFrom: [{ slug: 'a' }], reason_tags: ['price'] };
  const check = (reviews: unknown[]) => run(churn, { products: ['a', 'b'], samples: [{ observed_at: early, reviews }] });
  assert.equal(check([{ ...item, incentivized: true }]).action, 'CHECK_INCENTIVES');
  assert.equal(check([item, { ...item, id: '02' }]).action, 'SEEK_CORROBORATION');
  assert.equal(check([item, { ...item, id: '02', product: 'a', switchedFrom: [{ slug: 'b' }] }]).action, 'COMPARE_DIRECTIONS');
  const unknown = check([{ ...item, reason_tags: [] }]);
  assert.equal(unknown.action, 'VERIFY_SWITCH_REASON');
  assert.equal(unknown.switches_without_reason, 1);
});

test('B008 never derives origin from a G2 flag or an ambiguous list of former products', () => {
  const g2 = { id: 42, source: 'g2', productSlug: 'b', switchedFrom: true };
  const capterra = { id: 43, source: 'capterra', product: 'b', switchedFrom: [{ slug: 'a' }, { slug: 'c' }], incentivized: null };
  const data = { products: ['a', 'b'], samples: [{ observed_at: early, reviews: [g2, g2, capterra] }] };
  const result = run(churn, data);
  assert.equal(result.g2_switches_without_origin, 1);
  assert.equal(result.reviews_without_pair, 2);
  assert.equal(result.reported_switches, 0);
  assert.deepEqual(result.paths, []);
  for (const row of [g2, capterra]) {
    assert.ok(!churn.schema.safeParse({ ...data, samples: [{ observed_at: early, reviews: [{ ...row, switchedFrom: 'a' }] }] }).success);
  }
});

test('B036 compares index hints with EPO publication XML using publication number and date-publ', () => {
  // EP1000000A1, EP publication server. B220 and B320 are distinct from B140.
  const epo = { kind: 'epo', publication: { country: 'EP', 'doc-number': '1000000', kind: 'A1', 'date-publ': '20000517' },
    B220: '19991108', B320: '19981112', features: ['conveyor', 'reservoir'], locator: 'Claim 1' };
  const hints = [{ kind: 'patent_index', publicationNumber: 'EP1000000A1', publishedUtc: Date.parse('1998-11-12') / 1000 },
    { kind: 'patent_index', publicationNumber: 'EP1234567A1', publishedUtc: Date.parse('1997-01-01T06:00:00Z') / 1000 }];
  const config = { topic: 'Green brick manufacturing', cutoff_on: '2000-06-01', required_features: ['conveyor', 'reservoir'] };
  const result = run(patents, { ...config, samples: [{ observed_at: early, records: hints }, { observed_at: later, records: [epo] }] });
  assert.equal(result.earliest_public_on, '2000-05-17');
  assert.deepEqual(result.timeline, [{ kind: 'patent', reference: 'EP1000000A1', published_on: '2000-05-17',
    priority_on: '1998-11-12', filed_on: '1999-11-08' }]);
  assert.deepEqual(result.index_check, { pending: 1, date_disagreements: 1, check_first: ['EP1000000A1', 'EP1234567A1'] });
  assert.deepEqual(result.review, {
    action: 'COMPARE_EARLIER_DISCLOSURE', cutoff_on: config.cutoff_on, earlier_documents: 1, same_day_documents: 0,
    matching_documents: 1, focus: { kind: 'patent', published_on: '2000-05-17', locator: 'Claim 1',
      matched_features: ['conveyor', 'reservoir'], missing_features: [],
      verify_url: 'https://data.epo.org/publication-server/rest/v1.2/publication-dates/20000517/patents/EP1000000NWA1/document.xml' },
  });
  assert.equal(run(patents, { ...config, samples: [{ observed_at: early, records: hints }] }).earliest_public_on, null);
  assert.ok(!patents.schema.safeParse({ ...config, samples: [{ observed_at: early,
    records: [{ ...hints[0], publishedUtc: Date.parse('2000-05-17') }] }] }).success);
});

test('B036 never backdates a feature to another member, version, or the arXiv Atom submission', () => {
  const patent = { kind: 'patent', family_id: 'f1', publication_id: 'EP1234A1', published_on: '2025-01-01', features: ['a'] };
  const preprint = { kind: 'arxiv', arxiv_id: '2502.00001v1', published_on: '2025-02-03', features: ['b'] };
  const records = [patent, { ...patent, publication_id: 'US1234A1', features: ['b'] }, preprint,
    { ...preprint, arxiv_id: '2502.00001v2', published_on: '2025-03-02', features: ['a', 'b'] },
    { kind: 'arxiv', arxiv_id: '1706.03762v1', atom_published_at: '2017-06-12T17:57:34Z' }];
  const check = (cutoff_on: string) => run(patents, {
    topic: 'test', required_features: ['a', 'b'], cutoff_on, samples: [{ observed_at: early, records }],
  });
  const before = check('2025-03-01');
  assert.equal(before.earliest_public_on, '2025-01-01');
  assert.equal(before.unique_disclosures, 2);
  assert.deepEqual(before.review, { action: 'CHECK_MISSING_FEATURES', cutoff_on: '2025-03-01', earlier_documents: 3,
    same_day_documents: 0, matching_documents: 0, focus: { kind: 'patent', published_on: '2025-01-01',
      verify_url: 'https://patents.google.com/patent/EP1234A1', locator: null, matched_features: ['a'], missing_features: ['b'] } });
  assert.equal((check('2025-03-02').review as { action: string }).action, 'VERIFY_SAME_DAY_TIME');
  const after = check('2025-03-03').review as { matching_documents: number; focus: { verify_url: string } };
  assert.equal(after.matching_documents, 1);
  assert.equal(after.focus.verify_url, 'https://arxiv.org/abs/2502.00001v2');
});

test('B036 rejects an impossible publication before submission and a news update before its original', () => {
  const records = [
    { kind: 'arxiv', arxiv_id: '2502.00001', published_on: '2025-01-01', submitted_on: '2025-02-03' },
    { kind: 'news', url: 'https://press.example/a', published_on: '2025-02-03', updated_on: '2025-01-01' },
  ];
  const report = run(patents, { topic: 'test', samples: [{ observed_at: early, records }] });
  assert.deepEqual(report.timeline, []);
  assert.deepEqual(report.excluded, { conflicting_documents: 2, undated_records: 0, future_records: 0 });
});

test('B036 dates the original but withholds traits from an edited article or an unspecified arXiv version', () => {
  const news = { kind: 'news', url: 'https://press.example/edit', published_on: '2026-01-01',
    updated_on: '2026-02-28', features: ['sensor'], locator: 'revised text' };
  const paper = { kind: 'arxiv', arxiv_id: '2601.00001', published_on: '2026-01-07', features: ['sensor'] };
  const check = (records: object[]) => run(patents, { topic: 'test', cutoff_on: '2026-02-10',
    required_features: ['sensor'], samples: [{ observed_at: early, records }] });
  const result = check([news, paper]);
  assert.equal(result.earliest_public_on, '2026-01-01');
  assert.equal(result.unverified_feature_records, 2);
  assert.equal(check([paper, news, paper, news]).unverified_feature_records, 2);
  const review = result.review as { matching_documents: number; focus: { locator: string | null } };
  assert.equal(review.matching_documents, 0);
  assert.equal(review.focus.locator, null);
  const verified = check([{ ...news, original_verified: true, locator: 'original archive' },
    { ...paper, arxiv_id: '2601.00001v1' }]);
  assert.equal((verified.review as { matching_documents: number }).matching_documents, 2);
  assert.equal(check([news, { ...news, original_verified: true }]).unverified_feature_records, undefined);
});

test('B016 reads Meta archive IDs and epoch seconds without treating an unconsumed cursor as a stop', () => {
  const posted = { id: 'meta-004', pageId: creative.advertiser_id, active: true, angles: ['bundle'],
    startDate: Date.parse(later) / 1000, linkUrl: 'https://shop.example/bundle' };
  const before = { ...base, ads: [] };
  const sample = { observed_at: later, complete: true, ads: [posted] };
  const result = run(ads, { ...creative, samples: [before, sample] });
  assert.equal((result.changes as { confirmed_new: number }).confirmed_new, 1);
  const partial = run(ads, { ...creative, samples: [before, sample, {
    observed_at: latest, complete: true, truncated: true, ads: [{ ...posted, active: false }],
  }] });
  assert.equal(partial.last_complete, later);
  assert.equal(partial.action, 'RECAPTURE');
  assert.equal((partial.changes as { confirmed_stopped: number }).confirmed_stopped, 0);
  for (const change of [{ pageId: 'other' }, { startDate: Date.parse(later) }, { author: 'extra' }]) {
    assert.ok(!ads.schema.safeParse({ ...creative, samples: [{ ...sample, ads: [{ ...posted, ...change }] }] }).success);
  }
});

test('B016 marks inactive Meta rows as unconfirmed until a dated end is observed', () => {
  const row = { id: first.ad_id, pageId: creative.advertiser_id, active: false, angles: first.angles };
  const result = (endDate: number | null) => run(ads, { ...creative, samples: [
    base, { ...base, observed_at: later, ads: [{ ...row, endDate }] },
  ] });
  for (const end of [null, Date.parse(latest) / 1000]) {
    const inactive = result(end);
    assert.equal(inactive.inactive_unconfirmed, 1);
    assert.equal((inactive.changes as { confirmed_stopped: number }).confirmed_stopped, 0);
  }
  const ended = result(Date.parse(later) / 1000);
  assert.equal(ended.inactive_unconfirmed, 0);
  assert.equal((ended.changes as { confirmed_stopped: number }).confirmed_stopped, 1);
});

test('B016 does not assign old objections to a new asset using the same ad ID', () => {
  const updated = { ...first, video_id: 'new', angles: ['shipping'] };
  const result = (posted_at: string) => run(ads, { ...creative, samples: [
    { ...base, observed_at: later }, { ...base, observed_at: latest, ads: [updated],
      comments: [{ comment_id: 'm', ad_id: first.ad_id, objection: 'late', posted_at }] },
  ] });
  const old = result(early);
  assert.equal(old.action, 'COLLECT_FEEDBACK');
  assert.deepEqual(old.linked_objections, { count: 0, items: [] });
  assert.deepEqual(old.comment_evidence, { direct: 0, landing_only: 0, ambiguous: 0, outside_window: 1, unlinked: 0 });
  assert.equal(result(latest).action, 'REVIEW_NEW_CLAIM');
  const undated = (video_id?: string) => run(ads, { ...creative, samples: [base,
    { ...base, observed_at: later, ads: [updated],
      comments: [{ comment_id: 's', ad_id: first.ad_id, video_id, objection: 'late' }] },
  ] });
  assert.equal(undated().action, 'COLLECT_FEEDBACK');
  assert.equal(undated(updated.video_id).action, 'REVIEW_NEW_CLAIM');
});

test('B091 Google library evidence requires an observed advertiser, destination and matching date range', () => {
  const ad = { placement: 'sponsored', advertiser_id: 'AR123', landing_url: 'https://shop.partner.example/item' };
  const entry = { advertiserId: 'AR123', creativeId: 'CR123', domain: 'partner.example', firstShown: '2026-06-01', lastShown: '2026-06-02' };
  const sample = { observed_at: later, complete: true, results: [{ ...ad, library_ad: entry }] };
  assert.deepEqual(run(ads, { ...search, samples: [sample] }).repeated, { count: 0, items: [] });
  const check = (library_ad: object) => run(ads, { ...search, samples: [
    { observed_at: early, complete: true, results: [ad] }, { ...sample, results: [{ ...ad, library_ad }] },
  ] });
  const valid = check(entry);
  assert.deepEqual(valid.repeated, { count: 1, items: [{
    domain: 'shop.partner.example', advertiser_id: 'AR123', example_url: ad.landing_url, first_seen: early,
    last_seen: later, distinct_hours: 2, library_creative_to_check: 'CR123',
  }] });
  for (const change of [{ advertiserId: 'AR999' }, { domain: 'notpartner.example' }, { lastShown: '2026-06-01' }]) {
    const mismatch = check({ ...entry, ...change });
    assert.equal(mismatch.unmatched_library_rows, 1);
    assert.ok(!JSON.stringify(mismatch).includes('CR123'));
  }
});

test('B091 keeps the matching destination with the creative when the advertiser changes domains', () => {
  const ad = { placement: 'sponsored', advertiser_id: 'AR1' };
  const library_ad = { advertiserId: 'AR1', creativeId: 'CR2', domain: 'second.example',
    firstShown: '2026-06-01', lastShown: '2026-06-02' };
  const result = run(ads, { ...search, samples: [
    { observed_at: early, complete: true, results: [{ ...ad, landing_url: 'https://first.example/item' }] },
    { observed_at: later, complete: true, results: [{ ...ad, landing_url: 'https://second.example/item', library_ad }] },
    { observed_at: latest, complete: true, results: [{ ...ad, landing_url: 'https://third.example/item' }] },
  ] });
  assert.deepEqual(result.repeated, { count: 1, items: [{
    domain: 'second.example', advertiser_id: 'AR1', example_url: 'https://second.example/item', first_seen: early,
    last_seen: latest, distinct_hours: 3, library_creative_to_check: 'CR2',
  }] });
});

test('B008 bounded projections retain totals and reject an oversized G2 review page', () => {
  const reviews = Array.from({ length: 50 }, (_, i) => ({ id: i, source: 'g2', productSlug: 'b', switchedFrom: true }));
  const sample = { observed_at: early, reviews };
  const result = run(churn, { products: ['a', 'b'], samples: [sample, { ...sample, observed_at: later }] });
  assert.equal(result.g2_switches_without_origin, 50);
  assert.equal(result.reported_switches, 0);
  assert.ok(!churn.schema.safeParse({ products: ['a', 'b'], samples: [{ ...sample, reviews: [...reviews, reviews[0]] }] }).success);
});
