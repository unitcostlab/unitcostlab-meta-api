import assert from 'node:assert/strict';
import { test } from 'node:test';

// Old process settings must never reopen the removed trial and local-pilot surfaces.
process.env.UNITCOSTLAB_OPPORTUNITIES = '1';
process.env.UNITCOSTLAB_TRIAL_IDS = 'B15,B19';
process.env.UNITCOSTLAB_MATRIX = '1';
process.env.LOG_SILENT = '1';
delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
const { createAppRuntime } = await import('../src/core/runtime.js');
const { createHttpApp } = await import('../src/shells/http-server.js');
const { loadConfig } = await import('../src/config.js');
const { RECIPES } = await import('../src/recipes/index.js');
const { getStudioToolCatalog } = await import('../src/core/catalog.js');
const retired = [
  'packaging-fee-cliff', 'us-job-posting-compliance', 'promo-price-compliance', 'app-sdk-privacy-diff',
  'max-fob-reverse-calc', 'ad-landing-drift', 'unit-price-normalize', 'serp-intent-overlap',
  'cross-platform-topic-echo', 'wholesale-1688-moq-margin-room', 'return-vs-rewrite-triage',
  'local-review-inflection', 'tutorial-faq-gap-falsifier', 'brand-channel-price-gap', 'oss-major-upgrade-risk',
  'place-dedupe-increment', 'customs-bol-budget-probe', 'collectible-bid-grading-suite',
  'overseas-pain-to-sourcing-brief', 'vehicle-recall-complaint-roi', 'food-allergen-recall-qa',
  'music-catalog-split-audit', 'parcel-billing-adjustments', 'purchase-event-reconciliation',
  'chargeback-evidence-gaps', 'negative-keyword-replay', 'game-localization-preflight',
  'site-migration-redirects', 'dst-schedule-preview', 'tls-renewal-coverage',
];

test('retired slots and trial switches cannot grant access, even in a loopback development server', async t => {
  assert.equal(new Set(retired).size, 30);
  const config = loadConfig();
  for (const [host, publicBaseUrl] of [
    ['127.0.0.1', 'http://127.0.0.1:8788'],
    ['0.0.0.0', 'http://127.0.0.1:8788'],
    ['127.0.0.1', 'https://api.unitcostlab.com'],
  ] as const) {
    const rt = createAppRuntime({ configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:', host, publicBaseUrl, nodeEnv: 'development',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      x402: { ...config.x402, enabled: false }, llm: { ...config.llm, apiKey: '' },
      rateLimit: { windowMs: 60000, maxHits: 1000, maxBuckets: 100 },
    } });
    t.after(() => rt.close());
    const app = createHttpApp(rt);
    const { rawKey } = rt.creditLedger.createAccount({ label: 'release isolation', initialCredits: 100 });
    const post = (url: string, data: unknown) => app.request(url, { method: 'POST', headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + rawKey,
    }, body: JSON.stringify(data) });
    const list = (url: string) => post(url, { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    const all = [...RECIPES, ...getStudioToolCatalog(rt.config)];
    const index = JSON.parse(await (await app.request('/mcp-index.json')).text());
    assert.equal(index.recipes.length, 50);
    assert.equal(index.tools.length, 16);
    assert.deepEqual(index.studio_tools, all.map(t => t.mcpName));
    assert.ok(!JSON.stringify(index).includes('/mcp/pack/internal'));
    assert.equal((await list('/mcp/pack/internal')).status, 404);
    const studio = JSON.parse(await (await list('/mcp')).text());
    assert.deepEqual(studio.result.tools.map((x: { name: string }) => x.name), all.map(t => t.mcpName));
    for (const slug of retired) {
      assert.equal((await list('/mcp/' + slug)).status, 404, slug);
      assert.equal((await post('/v1/' + slug, {})).status, 404, slug);
      assert.equal((await app.request('/openapi/' + slug + '.json')).status, 404, slug);
    }
    assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 100);
    assert.deepEqual(rt.metrics.chargedByChannel, {});
  }
});

test('every single MCP and OAuth resource resolves to exactly its published tool without a debit', async t => {
  const config = loadConfig();
  const base = 'https://api.unitcostlab.com';
  const rt = createAppRuntime({ configOverrides: {
    ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: base,
    auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    x402: { ...config.x402, enabled: false }, llm: { ...config.llm, apiKey: '' },
    rateLimit: { windowMs: 60000, maxHits: 1000, maxBuckets: 100 },
  } });
  t.after(() => rt.close());
  const app = createHttpApp(rt);
  for (const tool of [...RECIPES, ...getStudioToolCatalog(rt.config)]) {
    const recipe = 'discoverability' in tool;
    const single = (recipe ? '/mcp/recipes/' : '/mcp/') + tool.slug;
    const list = await app.request(single, { method: 'POST', headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
    }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) });
    assert.equal(list.status, 200, single);
    const tools = JSON.parse(await list.text()).result.tools;
    assert.deepEqual(tools.map((x: { name: string }) => x.name), [tool.mcpName]);
    const metadata = await app.request('/.well-known/oauth-protected-resource' + single);
    assert.equal(metadata.status, 200, single);
    assert.equal(JSON.parse(await metadata.text()).resource, base + single);
    const displayed = base + single;
    const page = (recipe ? '/recipes/' : '/tools/') + tool.slug;
    for (const lang of ['en', 'zh-Hans', 'zh-Hant', 'de']) {
      const response = await app.request(page + '?lang=' + lang, { headers: { accept: 'text/html' } });
      assert.equal(response.status, 200, lang + ' ' + page);
      const html = await response.text();
      assert.ok(html.includes(displayed + '<') && html.includes(tool.mcpName), lang + ' ' + single);
    }
    const md = await app.request(page, { headers: { accept: 'text/markdown' } });
    assert.equal(md.status, 200, page);
    const text = await md.text();
    assert.ok(text.includes(displayed + '`') && text.includes(tool.mcpName), page);
  }
  assert.deepEqual(rt.metrics.chargedByChannel, {});
});
