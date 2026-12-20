import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { serve } from '@hono/node-server';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import { loadConfig } from '../src/config.js';
import { RECIPES } from '../src/recipes/index.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { compactResponseScalar } from '../src/shells/compact-required.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildMonidConnectorManifest } from '../src/shells/monid-connector.js';

test('Bazaar scalar reductions preserve bounds, nullability and exact enum members', () => {
  const text = { type: 'string', minLength: 1, maxLength: 3, pattern: '^[a-z]+$' };
  const integer = { type: 'integer', minimum: 0, maximum: 2 };
  const nil = { type: 'null' };
  const ajv = new AjvJsonSchemaValidator();
  for (const schema of [
    { type: 'string', enum: ['OPEN', 'HOLD'] }, { type: 'boolean', const: false }, { type: 'number', const: 0 },
    { anyOf: [nil, text] }, { anyOf: [integer, nil] }, { anyOf: [integer, text], default: 0 },
    { anyOf: [nil, { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 2 }] },
  ]) {
    const small = compactResponseScalar(schema);
    assert.ok(JSON.stringify(small).length < JSON.stringify(schema).length);
    const full = ajv.getValidator(schema as JsonSchemaType);
    const reduced = ajv.getValidator(small as JsonSchemaType);
    for (const value of ['', 'a', 'abc', 'abcd', 'ABC', 'OPEN', 'HOLD', '0', -1, 0, 0.5, 1, 2, 3, null, false, true, [], {}]) {
      assert.equal(reduced(value).valid, full(value).valid, JSON.stringify({ schema, value }));
    }
  }
  for (const schema of [
    { type: 'string', enum: ['0', 0] }, { type: 'integer', const: 0.5 },
    { anyOf: [{ ...text, enum: ['only'] }, integer] }, { anyOf: [integer, { type: 'number' }] },
    { anyOf: [text, integer], not: { const: 1 } }, { anyOf: [text, { ...nil, not: {} }] },
  ]) assert.deepEqual(compactResponseScalar(schema), schema);
});

// A same-cardinality substitution matters: a misspelled key must not replace
// a required one in closed objects compressed with minProperties.
function mutate(value: unknown, path: string, check: (path: string) => void): void {
  if (Array.isArray(value)) return mutate(value[0], path + '[0]', check);
  if (!value || typeof value !== 'object') return;
  const row = value as Record<string, unknown>;
  for (const [key, original] of Object.entries(row)) {
    const here = path + '.' + key;
    delete row[key];
    check('omit ' + here);
    row.unrecognized_field = original;
    check('rename ' + here);
    delete row.unrecognized_field;
    // Probe primitive bounds as well as the closed object structure.
    if (typeof original === 'number') {
      for (const probe of [0, 0.5, 1]) {
        row[key] = probe;
        check(here + ' = ' + probe);
      }
    } else if (original !== null) {
      row[key] = null;
      check('null ' + here);
    }
    row[key] = original;
    mutate(original, here, check);
  }
}

test('Shopify challenge stays under 8 KiB on a gateway subdomain without claiming a complete catalog', async t => {
  const defaults = loadConfig();
  const network = 'eip155:8453' as const;
  const payTo = '0x2222222222222222222222222222222222222222';
  const publicBaseUrl = 'https://shopify-catalog-diff.gateway.unitcostlab.example';
  const runtime = createAppRuntime({ configOverrides: {
    publicBaseUrl, ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { ...defaults.auth, required: true }, llm: { ...defaults.llm, apiKey: '' },
    x402: { ...defaults.x402, enabled: true, network, payTo },
  } });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime, { x402FacilitatorClient: {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
    async verify() { throw new Error('Unexpected payment verification'); },
    async settle() { throw new Error('Unexpected payment settlement'); },
  } });
  const tool = getStudioToolCatalog(runtime.config).find(entry => entry.slug === 'shopify-catalog-diff')!;
  const res = await app.request(tool.routePath, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(tool.inputExample) });
  assert.equal(res.status, 402);
  const header = res.headers.get('payment-required')!;
  const { resource, extensions } = JSON.parse(Buffer.from(header, 'base64').toString());
  assert.equal(resource.url, publicBaseUrl + tool.routePath);
  assert.ok(Buffer.byteLength(header) < 8192, 'payment-required bytes ' + Buffer.byteLength(header));
  const { input, output } = extensions.bazaar.info;
  assert.equal(input.body.baseline_context?.complete, undefined);
  assert.equal(input.body.current_context?.complete, undefined);
  assert.equal(output.example.summary.in_stock_price_cuts_count, 1);
});

test('all 28 proxy-sized HTTP challenges preserve the published input boundaries', async t => {
  process.env.LOG_SILENT = '1';
  const defaults = loadConfig();
  const network = 'eip155:8453' as const;
  const payTo = '0x2222222222222222222222222222222222222222';
  const runtime = createAppRuntime({ configOverrides: {
    publicBaseUrl: 'https://api.unitcostlab.com', ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { ...defaults.auth, required: true }, llm: { ...defaults.llm, apiKey: '' },
    x402: { ...defaults.x402, enabled: true, network, payTo },
    rateLimit: { ...defaults.rateLimit, maxHits: 200 },
  } });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime, { x402FacilitatorClient: {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
    async verify() { throw new Error('Unexpected payment verification'); },
    async settle() { throw new Error('Unexpected payment settlement'); },
  } });
  // Send extra response headers over a real loopback socket. An in-process
  // app.request() bypasses undici's parser and would miss a header overflow.
  const server = serve({ hostname: '127.0.0.1', port: 0, fetch: async request => {
    const response = await app.fetch(request);
    response.headers.set('x-simulated-proxy', 'x'.repeat(512));
    return response;
  } });
  t.after(() => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;
  const catalog = [
    ...RECIPES.map(recipe => ({ ...recipe, index: 0, scenarios: [{ taskSlug: recipe.slug, payload: recipe.inputExample, inputOverride: {} }] })),
    ...getStudioToolCatalog(runtime.config),
  ];
  const { endpoints } = buildMonidConnectorManifest(runtime.config) as {
    endpoints: { path: string; input_schema: JsonSchemaType }[];
  };
  const ajv = new AjvJsonSchemaValidator();
  let mutations = 0, presets = 0, largest = 0, largestBlock = 0;
  assert.equal(catalog.length, 56);
  for (const tool of catalog) {
    const res = await fetch(base + tool.routePath, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tool.inputExample),
      redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    await res.arrayBuffer();
    assert.equal(res.status, 402, tool.slug);
    assert.equal(res.headers.get('x-simulated-proxy')?.length, 512);
    const block = ['HTTP/1.1 ' + res.status + ' ' + res.statusText,
      ...Array.from(res.headers, ([name, value]) => name + ': ' + value), '', ''].join('\r\n');
    const blockBytes = Buffer.byteLength(block);
    assert.ok(blockBytes < 16_384, tool.slug + ' total response headers: ' + blockBytes);
    largestBlock = Math.max(largestBlock, blockBytes);
    const header = res.headers.get('payment-required');
    assert.ok(header, tool.slug);
    const bytes = Buffer.byteLength(header);
    const cap = tool.index >= 9 && tool.index <= 20 ? 8191 : 15500;
    assert.ok(bytes <= cap, tool.slug + ' header ' + bytes + ' > ' + cap);
    largest = Math.max(largest, bytes);
    const { extensions } = JSON.parse(Buffer.from(header, 'base64').toString());
    const { schema, info } = extensions.bazaar as BodyDiscoveryExtension;
    const compact = ajv.getValidator(schema as JsonSchemaType);
    const declaration = endpoints.find(e => e.path === tool.routePath)!.input_schema;
    const full = ajv.getValidator(declaration);
    assert.ok(compact(info).valid, tool.slug);
    for (const preset of tool.scenarios) {
      const body = JSON.parse(JSON.stringify(preset.payload ?? { ...tool.inputExample, ...preset.inputOverride }));
      const envelope = { ...info, input: { ...info.input, body } };
      assert.ok(full(body).valid && compact(envelope).valid, preset.taskSlug);
      presets++;
      const compare = (label: string) => {
        assert.equal(compact(envelope).valid, full(body).valid, label);
        mutations++;
      };
      mutate(body, preset.taskSlug, compare);
    }
  }
  assert.equal(presets, 107);
  assert.deepEqual(runtime.metrics.chargedByChannel, {});
  t.diagnostic(JSON.stringify({ presets, mutations, largest_header_bytes: largest, largest_simulated_block_bytes: largestBlock }));
});
