import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import { citation, fetchCitationRecords } from '../src/products/wave1/citation.js';
import { kyb } from '../src/products/wave1/kyb.js';
import { apps } from '../src/products/wave23/research.js';
import { createHttpApp } from '../src/shells/http-server.js';

const memory = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };
const rt = createAppRuntime({ configOverrides: memory });
after(() => rt.close());
const response = (url: string, data: unknown) => ({
  finalUrl: url, ok: true, status: 200, contentType: 'application/json', truncated: false, bodyText: JSON.stringify(data),
});

test('every #23, #25 and #26 catalog task yields an offline decision within the 3 KiB example budget', async t => {
  t.mock.method(Date, 'now', () => Date.parse(rt.sanctionsStore.syncedAt));
  const catalog = getStudioToolCatalog().filter(p => p.index >= 21 && p.index <= 28);
  assert.deepEqual(catalog.map(tool => tool.index), [23, 25, 26]);
  for (const tool of catalog) {
    const product = products.find(p => p.index === tool.index)!;
    for (const scenario of tool.scenarios) {
      const input = product.inputSchema.parse(scenario.payload);
      assert.ok(!input.live && !input.web_check && !input.verify_ios_versions, scenario.taskSlug);
      const result = await product.execute(rt, input);
      assert.match(result.output.decision.action, /^[A-Z_]+$/, scenario.taskSlug);
      assert.equal(result.upstreamCostUsd, 0);
      assert.ok(result.responseBytes <= 3072, scenario.taskSlug);
    }
  }
});

test('#23 inspect all exact DOI hits and distinguish a broken response from a missing paper', async () => {
  const doi = '10.1234/sample';
  const rows = [{ doi, pubTypeList: { pubType: ['Article'] } }, { doi, isRetracted: 'Y' }];
  for (const result of [rows, [...rows].reverse()]) {
    const signals = await fetchCitationRecords(doi, async url => ({ status: 'FOUND',
      data: url.includes('europepmc') ? { resultList: { result } } : {} }));
    assert.deepEqual(signals.map(r => r.signal), ['UNAVAILABLE', 'UNAVAILABLE', 'RETRACTED']);
  }
  await assert.rejects(fetchCitationRecords(doi, async () => ({ status: 'FOUND', data: {} })), { httpStatus: 503 });
});

test('#23 two official batch requests cover ten DOIs without copying a retraction to a linked preprint', async () => {
  const ids = Array.from({ length: 10 }, (_, i) => '10.1234/work-' + i);
  const works = ids.map((doi, i) => i ? { doi } : { doi, version_of: ids[1], endpoint: 'private-endpoint' });
  const urls: string[] = [];
  const runtime = { ...rt, citationRegistryFetcher: async (url: string) => {
    urls.push(decodeURIComponent(url));
    if (url.includes('crossref')) return response(url, { message: { items: ids.map((DOI, i) => ({
      DOI, title: ['Study'], ...(i === 1 && { 'updated-by': [{ type: 'retraction' }] }),
    })) } });
    return response(url, { resultList: { result: ids.map((doi, i) => ({
      doi, pubType: i === 1 ? 'Retracted Publication' : i === 2 ? 'Retraction of Publication' : 'Journal Article',
    })) } });
  } };
  const input = citation.inputSchema.parse({ works: [...works, works[0]], live: true });
  const out = citation.outputSchema.parse((await citation.execute(runtime, input)).output);
  assert.equal(urls.length, 2);
  assert.ok(urls.every(url => ids.every(id => url.includes(id)) && !url.includes('private-endpoint')));
  assert.equal(out.duplicate_dois, 1);
  assert.equal(out.decision.action, 'REVIEW_RETRACTION');
  assert.equal(out.decision.citation_index, 1);
  assert.deepEqual(out.decision.linked_to_flag, [0]);
  assert.deepEqual(out.citations.slice(0, 3).map(c => c.verdict), ['NO_FLAG_SEEN', 'RETRACTION_REVIEW', 'CHECK_NOTICE']);
  assert.equal(citation.inputSchema.safeParse({ works: [...works, { doi: '10.1234/over-limit' }], live: true }).success, false);
  assert.equal(citation.inputSchema.safeParse({ works: [{ doi: '10.1234/a/../b' }] }).success, false);
});

test('#25 name-only candidates and unsupported parent claims stay under review', async t => {
  t.mock.method(Date, 'now', () => Date.parse(rt.sanctionsStore.syncedAt));
  const input = kyb.inputSchema.parse(kyb.inputExample);
  const candidate = (await kyb.execute(rt, { ...input, lei: undefined })).output;
  assert.equal(candidate.verdict, 'REVIEW');
  assert.equal(candidate.lei, null);
  assert.equal(candidate.decision.action, 'REQUEST_LEI');
  input.expected_parent_lei = input.gleif_records[0]!.parent!.lei;
  assert.equal((await kyb.execute(rt, input)).output.decision.parent_check, 'ID_MATCH');
  input.expected_parent_lei = '000000EXAMPLELOOM101';
  const mismatch = (await kyb.execute(rt, input)).output;
  assert.deepEqual(mismatch.decision, { action: 'VERIFY_PARENT', parent_check: 'ID_MISMATCH' });
  delete input.gleif_records[0]!.parent;
  assert.equal((await kyb.execute(rt, input)).output.decision.parent_check, 'UNVERIFIED');
  assert.equal(kyb.inputSchema.safeParse({ ...input, expected_parent_lei: input.lei }).success, false);
});

test('#26 reject mismatched rollouts and conflicting review IDs before comparing low-star shares', async () => {
  const input = apps.inputSchema.parse(apps.inputExample);
  const [a, b] = input.stores;
  const observe = async () => (await apps.execute(rt, input)).output;
  const small = await observe();
  assert.equal(small.higher_low_star_share, 'ios-JP');
  assert.equal(small.decision.store, null);
  b!.release_id = 'early';
  const staged = await observe();
  assert.equal(staged.decision.action, 'ALIGN_RELEASES');
  assert.equal(staged.gap_pp, null);
  assert.equal(staged.stores[0]!.missing_features, null);
  b!.release_id = a!.release_id;
  b!.reviews.push({ ...b!.reviews[0]!, rating: 5 });
  const duplicate = await observe();
  assert.equal(duplicate.stores[1]!.reviews_needed, 1);
  assert.equal(duplicate.stores[1]!.conflicting_ids, 1);
  assert.equal(duplicate.decision.action, 'COLLECT_REVIEWS');
  b!.reviews.reverse();
  assert.deepEqual(await observe(), duplicate);
  for (const s of input.stores) {
    s.reviews = Array.from({ length: 30 }, (_, i) => ({
      id: 'r' + i, version: s.version, rating: s.country === 'JP' ? 1 : 5, body: 'Recording',
    }));
  }
  const mirrored = await observe();
  assert.deepEqual(mirrored.decision, { action: 'COLLECT_REVIEWS', store: null });
  assert.equal(mirrored.stores[0]!.conflicting_ids, 30);
  assert.equal(mirrored.stores[1]!.conflicting_ids, 30);
  for (const s of input.stores) {
    for (const review of s.reviews) review.id = s.country + '-' + review.id;
  }
  assert.deepEqual((await observe()).decision, { action: 'INVESTIGATE_STORE', store: 'ios-JP' });
});

test('#26 Apple Lookup receives only app and storefront metadata and holds stale comparisons', async () => {
  const input = apps.inputSchema.parse({ ...apps.inputExample, app_id: '12345678', verify_ios_versions: true });
  const requests: string[] = [];
  const runtime = { ...rt, iosVersionFetcher: async (url: string) => {
    requests.push(url);
    return response(url, { results: [{ trackId: 12345678, wrapperType: 'software', version: url.includes('country=US') ? '3.2' : '3.3' }] });
  } };
  const out = (await apps.execute(runtime, input)).output;
  assert.deepEqual(requests, ['US', 'JP'].map(cc => 'https://itunes.apple.com/lookup?id=12345678&country=' + cc + '&entity=software'));
  assert.equal(out.stores[1]!.current_ios_version, '3.3');
  assert.equal(out.decision.action, 'REFRESH_REVIEWS');
  assert.equal(out.higher_low_star_share, null);
  assert.equal(out.gap_pp, null);
  assert.ok(!apps.inputSchema.safeParse({ ...input, app_id: 'private-product' }).success);
});

test('official registry failures and wrong Apple IDs cost no credits', async t => {
  const runtime = createAppRuntime({
    configOverrides: { ...memory, auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
    citationRegistryFetcher: async url => response(url, {}),
    iosVersionFetcher: async url => response(url, { results: [{ trackId: 999999, wrapperType: 'software', version: '3.2' }] }),
  });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'local-only', initialCredits: 30 });
  for (const [tool, body] of [
    [citation, { works: [{ doi: '10.1234/demo' }], live: true }],
    [citation, { works: [{ doi: '10.1234/demo' }, { doi: '10.1234/other' }], live: true }],
    [apps, { ...apps.inputExample, app_id: '12345678', verify_ios_versions: true }],
  ] as const) {
    const res = await app.request(tool.catalog.routePath, { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey } });
    assert.equal(res.status, 503, tool.slug);
    assert.equal((await res.json() as { charged: boolean }).charged, false);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 30);
  }
});
