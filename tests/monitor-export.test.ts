import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { monitorExports } from '../scripts/matrix/export-monitors.js';
import { monitorCards } from '../src/portal/monitor-catalog.js';
import { monitorAnalysisName } from '../src/portal/monitor-mcp.js';
import { PORTAL_VERSION } from '../src/portal/discovery.js';

const root = new URL('../ops/monitor-distribution/', import.meta.url);
const actor = new URL('apify-demo/', root);
const demo = import(new URL('main.mjs', actor).href);
const cards = monitorCards('en');
const read = (name: string) => readFileSync(new URL(name, root), 'utf8');
const actorJSON = (name: string) => JSON.parse(read('apify-demo/.actor/' + name + '.json'));

it('regenerates all six product manifests and the matching catalog without editing existing channels', () => {
  const files = monitorExports();
  for (const [file, content] of files) assert.equal(read(file), content, file);
  const entries = JSON.parse(read('glama-listings.json')).listings;
  assert.equal(entries.length, 6);
  for (const [i, p] of cards.entries()) {
    const manifest = JSON.parse(read('mcp-registry/' + p.slug + '/server.json'));
    assert.equal(manifest.name, 'com.unitcostlab.api/' + p.slug);
    assert.equal(manifest.version, PORTAL_VERSION);
    assert.match(manifest.description, /Schedule/);
    assert.ok(manifest.description.length <= 100);
    assert.equal(manifest.remotes[0].type, 'streamable-http');
    assert.equal(manifest.remotes[0].url, 'https://api.unitcostlab.com/mcp/monitors/' + p.slug);
    assert.equal(manifest.remotes[0].headers[0].isSecret, true);
    assert.equal(manifest.remotes[0].headers[0].value, undefined);
    assert.deepEqual(entries[i].remote, manifest.remotes[0]);
    assert.equal(entries[i].analysisTool, monitorAnalysisName(p.slug));
  }
  const config = actorJSON('actor');
  assert.equal(config.name, 'unitcostlab-monitor-examples');
  assert.equal(config.usesStandbyMode, undefined);
  assert.equal(config.pricingModel, undefined);
  for (const key of [config.input, config.output, config.storages.dataset, config.dockerfile, config.readme]) {
    assert.ok(readFileSync(new URL('.actor/' + key, actor)).length);
  }
  const input = actorJSON('input_schema');
  assert.deepEqual(Object.keys(input.properties).sort(), ['example', 'source']);
  assert.equal(input.properties.example.enum.length, 18);
  assert.equal(input.properties.source.default, 'bundled');
});

it('serves all 11 built-in reports offline, including actual scenario results and executable discovery examples', async () => {
  const { runDemo } = await demo;
  const offline = async () => { throw Error('Unexpected network'); };
  const { rows, summary } = await runDemo({}, offline);
  assert.equal(rows.length, 11);
  assert.equal(summary.products, 6);
  assert.equal(summary.charged, false);
  for (const p of cards) {
    const filtered = await runDemo({ example: p.slug }, offline);
    assert.equal(filtered.rows.length, p.scenarios.length);
    for (const s of p.scenarios) {
      const selected = await runDemo({ example: s.id }, offline);
      assert.equal(selected.rows.length, 1);
      const [row] = selected.rows;
      assert.equal(row.credits_charged, 0);
      assert.equal(row.scenario, s.id);
      assert.deepEqual(row.sample_input, s.input);
      assert.deepEqual(row.sample_result, JSON.parse(JSON.stringify(s.result)));
      assert.equal(row.paid_analysis_credits, p.credits);
      assert.equal(row.analysis_tool, monitorAnalysisName(p.slug));
      assert.equal(row.mcp_discovery.method, 'tools/list');
    }
  }
});

it('isolates Apify storage credentials from optional public reads and only uses fixed platform stores', async () => {
  const { runApify } = await demo;
  const env = {
    APIFY_TOKEN: 'platform-token-for-test', ACTOR_DEFAULT_DATASET_ID: 'ds1', ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kv1',
    APIFY_API_BASE_URL: 'https://example.invalid', UNITCOSTLAB_API_KEY: 'unused-value',
  };
  const product = cards.find(p => p.slug === 'saas-churn-trigger-digest')!;
  const fetchMock = async (url: string, opts: RequestInit) => {
    const parsed = new URL(url);
    const headers = new Headers(opts.headers);
    assert.equal(opts.redirect, 'error');
    assert.ok(!JSON.stringify(opts).includes(env.UNITCOSTLAB_API_KEY));
    if (parsed.origin === 'https://api.unitcostlab.com') {
      assert.equal(opts.method, 'GET');
      assert.equal(headers.get('authorization'), null);
      assert.equal(opts.credentials, 'omit');
      assert.equal(parsed.pathname, '/monitors/' + product.slug);
      assert.equal(parsed.search, '?format=json&scenario=B008');
      return Response.json({ slug: product.slug, scenario: product.scenarios[0], charged: false, credits: product.credits });
    }
    assert.equal(parsed.origin, 'https://api.apify.com');
    assert.equal(headers.get('authorization'), 'Bearer ' + env.APIFY_TOKEN);
    assert.ok(!String(opts.body).includes(env.APIFY_TOKEN));
    switch (opts.method + ' ' + parsed.pathname) {
      case 'GET /v2/key-value-stores/kv1/records/INPUT':
        return Response.json({ example: 'B008', source: 'published' });
      case 'POST /v2/datasets/ds1/items':
        assert.equal(JSON.parse(String(opts.body))[0].scenario, 'B008');
        return Response.json({});
      case 'PUT /v2/key-value-stores/kv1/records/OUTPUT':
        assert.equal(JSON.parse(String(opts.body)).credits_charged, 0);
        return Response.json({});
      default: throw Error('Unexpected endpoint');
    }
  };
  const summary = await runApify(env, fetchMock);
  assert.equal(summary.reports, 1);
  assert.equal(summary.source, 'published');
  assert.equal(summary.charged, false);
});

it('defaults to offline reports for Apify runs without an INPUT record while rejecting authorization failures', async () => {
  const { runApify } = await demo;
  const env = { ACTOR_DEFAULT_DATASET_ID: 'd', ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'k', APIFY_TOKEN: 'dummy' };
  for (const record of [new Response(null, { status: 404 }), new Response('')]) {
    const summary = await runApify(env, async (url: string) => {
      assert.equal(new URL(url).origin, 'https://api.apify.com');
      return url.endsWith('/INPUT') ? record : new Response(null, { status: 201 });
    });
    assert.equal(summary.source, 'bundled');
    assert.equal(summary.reports, 11);
  }
  await assert.rejects(runApify(env, async () => new Response(null, { status: 401 })), /401/);
});

it('refuses credentials, unknown example selectors and unexpected remote data', async () => {
  const { runDemo } = await demo;
  for (const invalid of [
    { api_key: 'fake' }, { example: 'BAD' }, { source: 'https://example.org/' },
    { url: 'https://example.org/', source: 'published' }, { input: {} }, [], null,
  ]) {
    await assert.rejects(runDemo(invalid, () => { throw Error('Unexpected network'); }), /example|sample/);
  }
  for (const status of [400, 200]) {
    await assert.rejects(runDemo({ example: 'B008', source: 'published' }, async () =>
      Response.json({ charged: true }, { status })), /Cannot read|Unexpected public/);
  }
});
