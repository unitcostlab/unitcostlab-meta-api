import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createComboRuntime } from '../src/combos/orchestrator.js';
import { createComboStudioApp } from '../src/combos/server.js';
import type { SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';

const snapshot: SanctionsSnapshotFile = {
  version: 'fixture', synced_at: '2026-12-18T00:00:00Z',
  sources: [{ name: 'OFAC', url: 'https://example.com', count: 1 }, { name: 'DHS', url: 'https://example.org', count: 1 }],
  entries: [
    { id: '01', name: 'Example Listings', aliases: [], list: 'OFAC_SDN', program: 'TEST', effective_date: null, remarks_short: '' },
    { id: '02', name: 'Example Logistics', aliases: [], list: 'DHS_UFLPA', program: 'TEST', effective_date: null, remarks_short: '' },
  ],
};
const lei = '5493001KJTIIGC8Y1R12';
const entity = (name: string) => ({ id: lei, attributes: { entity: { status: 'ACTIVE', legalName: { name } } } });

async function invoke(slug: string, payload: object, response: (url: string) => unknown, sanctionsSnapshot = snapshot) {
  const runtime = await createComboRuntime({
    sanctionsSnapshot, nowIso: () => '2026-12-20T00:00:00Z',
    fetchImpl: async url => ({
      ok: true, status: 200, finalUrl: url, contentType: 'application/json',
      bodyText: JSON.stringify(response(url)), truncated: false,
    }),
  });
  try {
    const result = await createComboStudioApp(runtime).request('/v1/combos/' + slug, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return { status: result.status, charged: result.headers.get('X-Billing-Charged'), body: await result.json() as Record<string, unknown> };
  } finally {
    runtime.close();
  }
}

test('C01 ignores a Europe PMC retraction for another DOI', async () => {
  const result = await invoke('paper-retraction-audit', { doi: '10.1234/paper' }, url =>
    url.includes('europepmc') ? { resultList: { result: [{ doi: '10.1234/another', isRetracted: 'Y' }] } } : null);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.retraction_sources, []);
  assert.equal(result.body.verdict, 'DOI_NOT_FOUND_IN_REGISTRIES');
});

test('C01 requires exact DOIs even from direct Crossref and OpenAlex responses', async () => {
  const result = await invoke('paper-retraction-audit', { doi: '10.1234/paper' }, url =>
    url.includes('crossref') ? { message: { DOI: '10.1234/copy', title: ['RETRACTED'] } } : { is_retracted: true });
  assert.equal(result.body.registries_found, 0);
});

test('C13 sorts revisions before deduplication and excludes stale reviews', async () => {
  const place_summary = { place_id: 'shop', title: 'Cafe', lifetime_rating: 5, lifetime_review_count: 50 };
  const recent_reviews = [1, 2, 3, 4, 5].flatMap(id => [
    { review_id: String(id), rating: 1, published_at: '2026-12-11T12:00:00Z' },
    { review_id: 'stale-' + id, rating: 1, published_at: '2024-01-01T00:00:00Z' },
    { review_id: String(id), rating: 5, published_at: '2026-12-15T12:00:00Z' },
  ]);
  const result = await invoke('local-review-inflection', { place_summary, min_recent_reviews: 5, recent_reviews }, () => null);
  assert.equal(result.body.verdict, 'STABLE_NO_CLIFF_DETECTED');
  assert.equal(result.body.unique_recent_reviews, 5);
});

for (const [label, data] of Object.entries({
  empty: { ...snapshot, entries: [] }, stale: { ...snapshot, synced_at: '2026-12-01T00:00:00Z' },
  incomplete: { ...snapshot, sources: [] },
  partial: { ...snapshot, sources: snapshot.sources.slice(0, 1), entries: snapshot.entries.slice(0, 1) },
})) {
  test('C04 refuses ' + label + ' sanctions data without charging', async () => {
    const result = await invoke('gleif-entity-sanctions-graph', { lei }, () => ({ data: entity('River Trading') }), data);
    assert.equal(result.status, 503);
    assert.equal(result.charged, 'false');
    assert.equal(result.body.charged, false);
  });
}

test('C04 does not attribute a fuzzy or ambiguous GLEIF result to the queried business', async () => {
  const outcomes = await Promise.all([
    [entity('Rivers Trading Ltd')],
    [entity('River Trading'), { ...entity('River Trading'), id: 'HWUPKR0MPOU8FGXBT394' }],
  ].map(data => invoke('gleif-entity-sanctions-graph', { entity_name: 'River Trading' }, () => ({ data }))));
  for (const result of outcomes) {
    assert.equal(result.status, 200);
    assert.equal(result.body.lei, null);
    assert.equal(result.body.verdict, 'AMBIGUOUS_ENTITY_REVIEW');
  }
});
