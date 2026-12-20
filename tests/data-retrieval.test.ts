import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { DataReader } from '../src/core/monid-data.js';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';

// One subprocess, entirely local. None of the gateway methods read real credentials.
Object.assign(process.env, {
  LOG_SILENT: '1', INTEL_MONID_GATEWAY_PATH: '/example/no-network.mjs',
  INTEL_MONID_API_KEY: 'fixture', INTEL_MONID_DAILY_USD: '0.002', INTEL_MONID_SOURCES: 'ios',
});
const { createAppRuntime } = await import('../src/core/runtime.js');
const { createHttpApp } = await import('../src/shells/http-server.js');
const { products } = await import('../src/products/registry.js');
const { PRODUCT_INPUT_SCHEMAS } = await import('../src/shells/monid-connector.js');
const { pageUsd } = await import('../src/core/data-products.js');
const { apps } = await import('../src/products/wave23/research.js');

const appId = '12345678';
const ios = {
  search_parameters: { country: 'us', product_id: appId, sort: 'mostrecent', page: 1 },
  reviews: [5, 1, 4, 4, 2, 2].map((rating, i) => ({ id: 'hidden-review-' + i, rating, text: 'private-prose crash',
    reviewed_version: i === 5 ? 'Version 3.1' : 'Version 3.2', review_date: 'Feb 28, 2025' })),
};
const appleRecord = { results: [{ trackId: Number(appId), wrapperType: 'software', version: '3.2' }] };
const appleResponse = (url: string, data: unknown) => ({
  finalUrl: url, ok: true, status: 200, contentType: 'application/json', truncated: false, bodyText: JSON.stringify(data),
});
const live = { app_id: appId, live_ios_reviews: ['US'], review_feed: 'monid', min_reviews: 5, keywords: ['crash'] };
const meta = products.find(t => t.index === 26)!.catalog;

function setup(t: TestContext, reader?: DataReader) {
  const requested: string[] = [];
  const rt = createAppRuntime({
    dataReader: reader ?? (async (page, params) => {
      requested.push(page);
      assert.equal(page, 'ios');
      assert.deepEqual(params, ios.search_parameters);
      return { value: ios, usd: pageUsd };
    }),
    iosVersionFetcher: async url => {
      requested.push('apple');
      assert.equal(url, 'https://itunes.apple.com/lookup?id=' + appId + '&country=US&entity=software');
      return appleResponse(url, appleRecord);
    },
    configOverrides: { htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
  });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: 'local fixtures', initialCredits: 150 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  function post(path: string, data: unknown, key = rawKey, idem = '') {
    return app.request(path, { method: 'POST', headers: { 'content-type': 'application/json',
      accept: 'application/json, text/event-stream', ...(key && { authorization: 'Bearer ' + key }),
      ...(idem && { 'idempotency-key': idem }) }, body: JSON.stringify(data) });
  }
  return { rt, app, requested, post, balance, rawKey };
}

test('#26 serves the same facts in REST and scoped MCP, with per-page cost and one debit', async t => {
  const { requested, post, balance, app, rawKey } = setup(t);
  const index = JSON.parse(await (await app.request('/mcp-index.json')).text());
  assert.ok(index.tools.find((v: { id: string }) => v.id === '#26').data.source.includes('Monid'));
  const calls = ['apple', 'ios'];
  assert.equal(meta.upstreamCostCapUsd, pageUsd * 2);
  const before = balance();
  const key = 'once-per-request-26';
  const res = await post(meta.routePath, live, rawKey, key);
  const body = await res.text();
  assert.equal(res.status, 200, body);
  assert.ok(Buffer.byteLength(body) <= 3072);
  assert.doesNotMatch(body, /hidden-review|private-|fixture/);
  const result = JSON.parse(body);
  assert.equal(res.headers.get('X-Upstream-Cost-Usd'), pageUsd.toFixed(6));
  assert.deepEqual(requested.splice(0), calls);
  assert.equal(result.stores[0].same_version, 5);
  assert.equal(result.stores[0].low_star_count, 2);
  assert.equal(result.stores[0].low_star_pct, 40);
  assert.equal(result.stores[0].complaints[0].count, 2);
  assert.equal(result.acquisition.counts_by_store[0].earliest_update, '2025-02-28');
  assert.deepEqual(result.acquisition.counts_by_store[0].version_counts, [
    { version: '3.2', reviews: 5 }, { version: '3.1', reviews: 1 },
  ]);
  assert.equal(balance(), before - meta.creditsPerCall);
  const rpc = { jsonrpc: '2.0', id: 26, method: 'tools/call', params: { name: meta.mcpName, arguments: live } };
  const duplicate = JSON.parse(await (await post('/mcp/pack/data', rpc, rawKey, key)).text());
  assert.ok(duplicate.result.isError);
  assert.equal(balance(), before - meta.creditsPerCall);
  assert.deepEqual(requested, []);
  const mcp = JSON.parse(await (await post('/mcp/pack/data', rpc)).text());
  assert.deepEqual(requested.splice(0), calls);
  assert.equal(mcp.result.structuredContent.acquisition.source, result.acquisition.source);
  assert.deepEqual(mcp.result.structuredContent.decision, result.decision);
  assert.equal(balance(), before - 2 * meta.creditsPerCall);
  const old = await post(meta.routePath, meta.inputExample);
  assert.equal(old.status, 200);
  assert.equal(old.headers.get('X-Upstream-Cost-Usd'), '0.000000');
  assert.deepEqual(requested, []);
});

test('reject mixed modes before any source runs, and never charge for missing upstream data', async t => {
  let count = 0;
  const { requested, post, balance } = setup(t, async () => { count++; return { value: {}, usd: pageUsd }; });
  const ajv = new AjvJsonSchemaValidator();
  const validate = ajv.getValidator(PRODUCT_INPUT_SCHEMAS[meta.slug]!);
  assert.ok(validate(live).valid);
  const invalid = [
    { ...live, verify_ios_versions: true }, { ...live, live_ios_reviews: ['US', 'US'] },
    { ...live, keywords: ['a'.repeat(41)] }, { ...meta.inputExample, review_feed: 'monid' },
    { ...meta.inputExample, ...live },
  ];
  for (const body of invalid) {
    assert.equal(validate(body).valid, false, JSON.stringify(body));
    assert.equal((await post(meta.routePath, body)).status, 400);
  }
  assert.equal((await post(meta.routePath, live, '')).status, 401);
  assert.equal(count, 0);
  assert.deepEqual(requested, []);
  const res = await post(meta.routePath, live);
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(await res.text()).charged, false);
  assert.equal(count, 1);
  assert.equal(balance(), 150);
});

test('Apple and Monid never substitute for each other. Identity, dates and the exact storefront must match', async t => {
  let reads = 0;
  const { rt } = setup(t, async () => { reads++; return { value: ios, usd: pageUsd }; });
  const input = apps.inputSchema.parse(live);
  await assert.rejects(apps.execute({ ...rt, iosVersionFetcher: async url => appleResponse(url,
    { results: [{ ...appleRecord.results[0], trackId: 12345679 }] }) }, input));
  assert.equal(reads, 0);
  for (const value of [
    { ...ios, search_parameters: { ...ios.search_parameters, country: 'gb' } },
    { ...ios, reviews: [{ ...ios.reviews[0], review_date: 'Feb 29, 2025' }] },
    { ...ios, reviews: [{ ...ios.reviews[0], review_date: 'Dec 31, 2999' }] },
    { ...ios, reviews: [] },
  ]) await assert.rejects(apps.execute({ ...rt, dataReader: async () => ({ value, usd: pageUsd }) }, input));
  const rss = apps.inputSchema.parse({ ...live, review_feed: 'apple' });
  const feed = (id: string) => ({ feed: { id: { label: id }, entry: [{
    id: { label: 'private-id' }, 'im:version': { label: '3.2' }, 'im:rating': { label: '2' },
    updated: { label: '2025-01-01T11:00:00+03:00' }, content: { label: 'private-prose' },
  }] } });
  const fetchFeed = (valid: boolean) => async (url: string) =>
    appleResponse(url, url.includes('/lookup') ? appleRecord : feed(valid ? url : 'another-storefront'));
  await assert.rejects(apps.execute({ ...rt, iosVersionFetcher: fetchFeed(false) }, rss));
  const { output, upstreamCostUsd } = await apps.execute({ ...rt, iosVersionFetcher: fetchFeed(true) }, rss);
  assert.equal(upstreamCostUsd, 0);
  assert.equal(output.acquisition?.counts_by_store[0]?.latest_update, '2025-01-01T08:00:00.000Z');
  assert.equal(output.stores[0]?.same_version, 1);
  assert.doesNotMatch(JSON.stringify(output), /private-/);
  assert.equal(reads, 0);
});
