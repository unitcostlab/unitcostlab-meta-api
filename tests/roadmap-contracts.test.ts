import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';
import { serve } from '@hono/node-server';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { validateDiscoveryExtension, type BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildMonidConnectorManifest, buildOpenApiSpec, PRODUCT_INPUT_SCHEMAS } from '../src/shells/monid-connector.js';
import { buildX402RoutesConfig } from '../src/shells/x402-middleware.js';

process.env.LOG_SILENT = '1';
const defaults = loadConfig();
const network = 'eip155:8453' as const;
const payTo = '0x2222222222222222222222222222222222222222';
const config = loadConfig({
  publicBaseUrl: 'https://api.unitcostlab.com', ledgerDbPath: ':memory:', htsDbPath: ':memory:',
  auth: { ...defaults.auth, required: true }, llm: { ...defaults.llm, apiKey: '' },
  x402: { ...defaults.x402, enabled: true, network, payTo },
  rateLimit: { ...defaults.rateLimit, maxHits: 200 },
});
const catalog = getStudioToolCatalog(config);
const ajv = new AjvJsonSchemaValidator();
type Media = { content: { 'application/json': { schema: JsonSchemaType; example?: unknown } } };
type Guide = {
  read_first: string[]; evidence: string; limitation: string; opt_in?: string;
  lookups?: { source: string; fields_sent: string[] }[];
};
type Preset = { task_slug: string; title: string; summary: string; id?: string; input: Record<string, unknown> };
type Operation = {
  operationId: string; parameters: { name: string; in: string }[];
  'x-credits-per-call': number; 'x-price-usd': number; 'x-max-payload-bytes': number;
  'x-decision-guide': Guide; 'x-scenarios': Preset[];
  requestBody: Media; responses: Record<number, Media & { description: string; headers?: Record<string, unknown> }>;
};
type Endpoint = {
  id: string; method: string; path: string; credits_per_call: number; price_usd: number;
  billing_policy: string; max_payload_bytes: number; input_schema: JsonSchemaType; output_schema: JsonSchemaType;
  sample_input: unknown; errors: Record<number, string>; retry_policy: { idempotency_header: string; duplicate_status: number };
  decision_guide: Guide; scenarios: Preset[];
};
const spec = buildOpenApiSpec(config) as {
  openapi: string; info: { version: string }; paths: Record<string, { post?: Operation }>;
};
const manifest = buildMonidConnectorManifest(config) as { api_version: string; endpoints: Endpoint[] };
const byRoute = new Map(manifest.endpoints.map(e => [e.path, e]));
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));
const request = (body: unknown, headers = {}) => ({
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});

test('OpenAPI, Monid and x402 expose the same 38 synchronous operations and prices', () => {
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.info.version, '1.6.0');
  assert.equal(manifest.api_version, spec.info.version);
  assert.equal(catalog.length, 38);
  const paths = catalog.map(tool => tool.routePath).sort();
  assert.equal(new Set(paths).size, 38);
  assert.deepEqual(Object.keys(spec.paths).filter(p => spec.paths[p]?.post).sort(), paths);
  assert.deepEqual(manifest.endpoints.map(e => e.path).sort(), paths);
  assert.deepEqual(Object.keys(buildX402RoutesConfig(config)).sort(), paths.map(p => 'POST ' + p));
  assert.ok(!paths.some(path => path.startsWith('/v1/monitors')));
  for (const tool of catalog) {
    const op = spec.paths[tool.routePath]!.post!;
    const endpoint = byRoute.get(tool.routePath)!;
    assert.equal(op.operationId, tool.mcpName, tool.slug);
    assert.equal(endpoint.method, 'POST');
    assert.equal(endpoint.id, tool.mcpName);
    assert.equal(endpoint.billing_policy, 'charge_on_200_only');
    assert.equal(endpoint.credits_per_call, tool.creditsPerCall, tool.slug);
    assert.equal(endpoint.price_usd, tool.priceUsd, tool.slug);
  }
});

test('new contracts publish executable inputs, output fields, retry and failure semantics', () => {
  assert.equal(products.length, 18);
  assert.deepEqual(Object.keys(PRODUCT_INPUT_SCHEMAS).sort(), products.map(p => p.slug).sort());
  for (const product of products) {
    const { catalog: tool } = product;
    const op = spec.paths[tool.routePath]!.post!;
    const endpoint = byRoute.get(tool.routePath)!;
    const input = op.requestBody.content['application/json'];
    const output = op.responses[200]!.content['application/json'];
    assert.equal(op['x-price-usd'], tool.priceUsd);
    assert.equal(op['x-credits-per-call'], tool.creditsPerCall);
    assert.equal(op['x-max-payload-bytes'], tool.maxPayloadBytes);
    assert.equal(endpoint.max_payload_bytes, tool.maxPayloadBytes);
    assert.deepEqual(input.schema, PRODUCT_INPUT_SCHEMAS[tool.slug]);
    assert.deepEqual(input.schema, endpoint.input_schema);
    assert.deepEqual(output.schema, endpoint.output_schema);
    assert.deepEqual(Object.keys(input.schema.properties!).sort(), Object.keys(product.shape.shape).sort());
    assert.deepEqual(Object.keys(output.schema.properties!).sort(), Object.keys(product.outputSchema.shape).sort());
    assert.deepEqual(input.example, tool.inputExample);
    assert.deepEqual(endpoint.sample_input, input.example);
    const validate = ajv.getValidator(input.schema);
    for (const sample of [input.example, ...product.scenarios.map(s => s.payload)]) {
      const body = wire(sample);
      product.inputSchema.parse(body);
      const check = validate(body);
      assert.ok(check.valid, tool.slug + ' ' + check.errorMessage);
    }
    assert.equal(validate({ ...tool.inputExample, unknown_field: true }).valid, false, tool.slug);
    if (tool.index === 33) {
      const card = wire(tool.inputExample);
      card.analysis.local_id = 'A215';
      product.inputSchema.parse(card);
      assert.equal(validate(card).valid, true, 'Case-insensitive alphanumeric card ID');
      card.analysis.local_id = 'A/215';
      assert.equal(validate(card).valid, false, 'Card ID cannot include punctuation');
    }
    assert.ok(op.parameters.some(p => p.in === 'header' && p.name === 'Idempotency-Key'));
    assert.equal(endpoint.retry_policy.idempotency_header, 'Idempotency-Key');
    assert.equal(endpoint.retry_policy.duplicate_status, 409);
    assert.ok(op.responses[402]!.headers?.['PAYMENT-REQUIRED']);
    assert.ok(op.responses[429]!.headers?.['Retry-After']);
    for (const code of [400, 401, 402, 409, 413, 429, 503]) {
      assert.ok(endpoint.errors[code], tool.slug);
      assert.ok(op.responses[code]!.description.includes(endpoint.errors[code]!), tool.slug);
      assert.ok(op.responses[code]!.content['application/json'].schema.properties?.error);
    }
  }
});

function offlineGateway(t: TestContext) {
  const runtime = createAppRuntime({ configOverrides: config });
  t.after(() => runtime.close());
  const verify = t.mock.fn(async () => { throw new Error('Unexpected payment verification'); });
  const settle = t.mock.fn(async () => { throw new Error('Unexpected settlement'); });
  t.after(() => {
    assert.equal(verify.mock.callCount(), 0);
    assert.equal(settle.mock.callCount(), 0);
  });
  const app = createHttpApp(runtime, { x402FacilitatorClient: {
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
    verify, settle,
  } });
  return { runtime, app };
}

test('published input constraints catch conflicting evidence before a buyer requests a quote', async t => {
  const { app, runtime } = offlineGateway(t);
  const sample = (index: number) => wire(products.find(p => p.index === index)!.inputExample);
  const cases: [number, string, unknown][] = [
    [21, 'US without duty', { ...sample(21), us_duty_pct: undefined }],
    [21, 'US without Chapter 99 scope', { ...sample(21), us_chapter99: undefined }],
    [21, 'US charges outside US', { ...sample(21), market: 'CA' }],
    [21, 'USD settlement', { ...sample(21), settlement_currency: 'USD', usd_per_settlement_currency: 2 }],
    [21, 'USD quote', { ...sample(21), quote_currency: 'USD', usd_per_quote_currency: 2 }],
    [21, 'invalid settlement currency', { ...sample(21), settlement_currency: 'ZZZ' }],
    [22, 'order verification', { ...sample(22), reports: [{ ...sample(22).reports[0], source: 'shop', verified_order: true }] }],
    [23, 'registry plus live', { ...sample(23), live: true }],
    [25, 'missing registry snapshot', { payee_name: 'Example Corp' }],
    [25, 'mixed registry evidence', { ...sample(25), live: true }],
    [25, 'no lookup ID', { payee_name: 'Example Corp', live: true }],
    [25, 'RDAP without domain', { ...sample(25), rdap_record: { domain: 'example.org', registration_date: '2026-01-01' } }],
    [26, 'invalid Apple ID', { ...sample(26), app_id: 'design-notes', verify_ios_versions: true }],
    [26, 'no iOS storefront', { ...sample(26), app_id: '123456', verify_ios_versions: true,
      stores: [{ ...sample(26).stores[0], platform: 'android' }] }],
    [27, 'private web terms', { ...sample(27), request: 'someone@example.com', web_check: { country_code: 'US' } }],
    [28, 'invalid checkout currency', { ...sample(28), channels: [{ ...sample(28).channels[0], currency: 'ZZZ' }] }],
    [28, 'invalid day of month', { ...sample(28), needed_by: '2026-02-30' }],
    [28, 'century without a leap day', { ...sample(28), needed_by: '2100-02-29' }],
    [29, 'two registry sources', { ...sample(29), verify_npm: true }],
    [30, 'missing longitude', { ...sample(30), incoming: [{ source: 'maps', lat: 30 }] }],
    [30, 'missing latitude', { ...sample(30), baseline: [{ source: 'maps', lon: 30 }] }],
    [31, 'two tariff quotes', { ...sample(31), tendata: {
      as_of: '2026-12-01', tier_a_usd: 0.1, tier_b_usd: 0.2, standard_usd: 0.3,
    } }],
    [32, 'no site evidence', { domain: 'example.org' }],
    [32, 'two site sources', { ...sample(32), live: true }],
    [33, 'missing asks', { analysis: { ...sample(33).analysis, ask_comps: undefined } }],
    [33, 'missing trades', { analysis: { ...sample(33).analysis, sold_comps: undefined } }],
    [33, 'unidentified sales receipt', { analysis: { ...sample(33).analysis, sold_comps: undefined,
      accepted_offers: { as_of: '2026-12-19', output: { data: { items: [] } } } } }],
    [33, 'duplicate sales sources', { analysis: { ...sample(33).analysis,
      accepted_offers: { route: 'compsapi', as_of: '2026-12-19', output: { data: { items: [] } } } } }],
    [33, 'wrong grading scenario', { analysis: { ...sample(33).analysis, target_grade: 'PSA 9' } }],
    [36, 'nine-digit GTIN', { ...sample(36), barcode: '123456789' }],
    [36, 'empty allergen tag', { ...sample(36), allergens: ['en:'] }],
    [36, 'separator-only tag', { ...sample(36), allergens: [' FR:--- '] }],
    [37, 'repeated track', { ...sample(37), listings: [sample(37).listings[0], sample(37).listings[0]] }],
    [38, 'missing alert coverage', { ...sample(38), nws_alerts: undefined }],
    [38, 'snapshot and live alert', { ...sample(38), live_nws: true }],
  ];
  const extensions = new Map<number, BodyDiscoveryExtension>();
  const missed: string[] = [];
  for (const [index, label, input] of cases) {
    const product = products.find(p => p.index === index)!;
    const { routePath } = product.catalog;
    const body = wire(input);
    assert.equal(product.inputSchema.safeParse(body).success, false, label);
    const rejected = await app.request(routePath, request(body));
    assert.equal(rejected.status, 400, label);
    assert.equal(rejected.headers.has('payment-required'), false, label);
    let ext = extensions.get(index);
    if (!ext) {
      const quote = await app.request(routePath, request(product.inputExample));
      ext = JSON.parse(Buffer.from(quote.headers.get('payment-required')!, 'base64').toString()).extensions.bazaar as BodyDiscoveryExtension;
      extensions.set(index, ext);
    }
    const info = { ...ext.info, input: { ...ext.info.input, body } };
    if (validateDiscoveryExtension({ ...ext, info }).valid) missed.push('Bazaar ' + label);
    if (ajv.getValidator(byRoute.get(routePath)!.input_schema)(body).valid) missed.push('Monid/OpenAPI ' + label);
  }
  assert.deepEqual(runtime.metrics.chargedByChannel, {});
  assert.deepEqual(missed, []);
});

test('all buyer scenarios execute offline and their decision pointers resolve in actual responses', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T00:00:00Z') });
  const { app, runtime } = offlineGateway(t);
  const tasks = new Set<string>();
  let numbered = 0;
  for (const product of products) {
    const { routePath, slug } = product.catalog;
    const tool = catalog.find(c => c.slug === slug)!;
    const endpoint = byRoute.get(routePath)!;
    const op = spec.paths[routePath]!.post!;
    const guide = endpoint.decision_guide;
    assert.deepEqual(guide, op['x-decision-guide'], slug);
    assert.deepEqual(endpoint.scenarios, op['x-scenarios'], slug);
    assert.equal(endpoint.scenarios.length, tool.scenarios.length, slug);
    assert.ok(guide.read_first.length && guide.evidence && guide.limitation, slug);
    assert.equal(!!guide.lookups?.length, tool.openWorldHint, slug);
    if (guide.opt_in) assert.ok(endpoint.input_schema.properties?.[guide.opt_in], slug);
    const validate = ajv.getValidator(endpoint.input_schema);
    const validateOutput = ajv.getValidator(endpoint.output_schema);
    const quote = await app.request(routePath, request(tool.inputExample));
    const ext: BodyDiscoveryExtension = JSON.parse(Buffer.from(quote.headers.get('payment-required')!, 'base64').toString()).extensions.bazaar;
    for (const scenario of endpoint.scenarios) {
      const { task_slug, id } = scenario;
      const preset = tool.scenarios.find(s => s.taskSlug === task_slug)!;
      assert.equal(tasks.has(task_slug), false, task_slug);
      tasks.add(task_slug);
      if (id) numbered++;
      assert.equal(id, preset.id);
      assert.equal(scenario.title, preset.title);
      assert.equal(scenario.summary, preset.summary);
      const body = wire(scenario.input);
      assert.deepEqual(body, wire(preset.payload ?? { ...tool.inputExample, ...preset.inputOverride }));
      if (guide.opt_in) assert.ok(!body[guide.opt_in], 'Preset would contact an upstream: ' + task_slug);
      const validation = validate(body);
      assert.ok(validation.valid, task_slug + ' ' + validation.errorMessage);
      const info = { ...ext.info, input: { ...ext.info.input, body } };
      const bazaar = validateDiscoveryExtension({ ...ext, info });
      assert.ok(bazaar.valid, task_slug + ' ' + bazaar.errors?.join(', '));
      const executed = await product.execute(runtime, product.inputSchema.parse(body));
      const result = wire(executed.output);
      const check = validateOutput(result);
      assert.ok(check.valid, task_slug + ' ' + check.errorMessage);
      assert.equal(executed.upstreamCostUsd, 0, task_slug);
      for (const pointer of guide.read_first) {
        assert.match(pointer, /^\/[a-z_]+(?:\/[a-z_]+)*$/);
        const value = pointer.slice(1).split('/').reduce((obj, field) => obj?.[field], result);
        assert.notEqual(value, undefined, task_slug + ' missing ' + pointer);
      }
    }
  }
  assert.equal(numbered, 55);
  assert.equal(tasks.size, 87);
});

test('quotes distinguish opt-in routes without sending evidence or reflecting private values', async t => {
  const { app, runtime } = offlineGateway(t);
  const sample = (index: number) => wire(products.find(p => p.index === index)!.inputExample);
  const doi = '10.1234/private-case';
  const cases: [number, unknown, string[]][] = [
    [23, { works: [{ doi }, { doi: 'https://doi.org/10.1234/PRIVATE-CASE' }], live: true }, ['Crossref', 'Europe PMC', 'OpenAlex']],
    [23, { works: [{ doi }, { doi: '10.1234/second' }], live: true }, ['Crossref', 'Europe PMC']],
    [25, { payee_name: 'private-case', lei: '5493001KJTIIGC8Y1R12', live: true }, ['GLEIF']],
    [25, { payee_name: 'private-case', vat_id: 'DE000000000', website_domain: 'private-case.org', live: true }, ['VIES', 'RDAP']],
    [26, { ...sample(26), app_id: '284882215', verify_ios_versions: true }, ['Apple Lookup']],
    [27, { ...sample(27), request: 'private-case', web_check: { country_code: 'US' } }, ['Configured web search']],
    [29, { ...sample(29), package: 'private-case', registry: undefined, verify_npm: true }, ['npm']],
    [32, { domain: 'private-case.org', live: true }, ['DNS', 'RDAP', 'Website HTTPS']],
    [38, { ...sample(38), live_nws: true, starts: '2090-06-01T18:00:00Z', ends: '2090-06-01T21:00:00Z',
      observed_at: undefined, nws_alerts: undefined }, ['NWS']],
  ];
  for (const [index, input, expected] of cases) {
    const tool = catalog.find(c => c.index === index)!;
    const response = await app.request(tool.routePath, request(input));
    const data = wire(await response.json());
    assert.equal(response.status, 402, tool.slug + ' ' + JSON.stringify(data));
    assert.equal(data.preflight.mode, 'live_requested');
    assert.deepEqual(data.preflight.lookups.map((l: { source: string }) => l.source), expected, tool.slug);
    assert.doesNotMatch(JSON.stringify(data), /private-case|284882215|DE000000000|5493001KJTIIGC8Y1R12/i);
    assert.ok(ajv.getValidator(byRoute.get(tool.routePath)!.input_schema)(wire(input)).valid, tool.slug);
  }
  const vehicle = catalog.find(c => c.index === 35)!;
  const missing = await app.request(vehicle.routePath, request({ ...vehicle.inputExample, nhtsa_campaigns: null }));
  assert.deepEqual(wire(await missing.json()).preflight.missing_evidence, ['nhtsa_campaigns']);
  assert.deepEqual(runtime.metrics.chargedByChannel, {});
});

test('all 38 Base USDC quotes reach an HTTP client with valid Bazaar discovery', async t => {
  const { runtime, app } = offlineGateway(t);
  assert.deepEqual(await (await app.request('/openapi.json')).json(), wire(spec));
  assert.deepEqual(await (await app.request('/monid-connector.json')).json(), wire(manifest));
  // In-process requests alone cannot detect oversized PAYMENT-REQUIRED headers.
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 });
  t.after(() => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;
  for (const tool of catalog) {
    const res = await fetch(base + tool.routePath, {
      ...request(tool.inputExample), signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    const body = await res.json() as { error: string; price_usd: number; network: string };
    assert.equal(res.status, 402, tool.slug + ' ' + JSON.stringify(body));
    assert.equal(body.error, 'PAYMENT_REQUIRED');
    assert.equal(body.price_usd, tool.priceUsd, tool.slug);
    assert.equal(body.network, network);
    const header = res.headers.get('payment-required');
    assert.ok(header, tool.slug);
    assert.ok(Buffer.byteLength(header, 'utf8') <= 15500, `${tool.slug} PAYMENT-REQUIRED header too large for proxy headroom: ${Buffer.byteLength(header, 'utf8')}`);
    const challenge = JSON.parse(Buffer.from(header, 'base64').toString());
    assert.equal(challenge.x402Version, 2);
    assert.equal(challenge.resource.url, config.publicBaseUrl + tool.routePath);
    assert.equal(challenge.accepts.length, 1);
    const [quote] = challenge.accepts;
    assert.equal(quote.scheme, 'exact');
    assert.equal(quote.network, network);
    assert.equal(quote.asset.toLowerCase(), '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913');
    assert.equal(quote.payTo, payTo);
    assert.equal(quote.amount, String(Math.round(tool.priceUsd * 1_000_000)), tool.slug);
    const bazaar: BodyDiscoveryExtension = challenge.extensions.bazaar;
    assert.equal(bazaar.info.input.method, 'POST');
    const checked = validateDiscoveryExtension(bazaar);
    assert.ok(checked.valid, tool.slug + ' ' + checked.errors?.join(', '));
    if (tool.index < 21) continue;
    const preview = wire(body);
    assert.equal(preview.credits_required, tool.creditsPerCall);
    assert.equal(preview.billing_policy, 'charge_on_200_only');
    assert.equal(preview.charged, false);
    assert.equal(preview.preflight.mode, 'snapshot');
    assert.deepEqual(preview.preflight.lookups, []);
    assert.deepEqual(preview.preflight.read_first, byRoute.get(tool.routePath)!.decision_guide.read_first);
    assert.ok(ajv.getValidator(spec.paths[tool.routePath]!.post!.responses[402]!.content['application/json'].schema)(body).valid);
    assert.deepEqual(bazaar.info.input.body, wire(tool.inputExample), tool.slug);
    assert.deepEqual(bazaar.info.output, { type: 'json' });
    const strippedOutput = JSON.parse(JSON.stringify(byRoute.get(tool.routePath)!.output_schema, (k, v) =>
      (k === 'description' && typeof v === 'string') || (k === 'format' && v === 'date') ? undefined : v));
    assert.deepEqual(bazaar.schema.properties.output?.properties?.example, strippedOutput);
    if (tool.index === 38) {
      const input = { ...bazaar.info.input, body: { ...tool.inputExample, venue: [10, 91] } };
      assert.equal(validateDiscoveryExtension({ ...bazaar, info: { ...bazaar.info, input } }).valid, false);
    }
  }
  assert.deepEqual(runtime.metrics.chargedByChannel, {});
});

test('new routes reject invalid inputs before payment, deliver schema-valid results and reject prepaid replays', async t => {
  // Match the dated offline sanctions fixture used by the entity check.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T00:00:00Z') });
  const { runtime, app } = offlineGateway(t);
  const initialCredits = products.reduce((sum, p) => sum + p.catalog.creditsPerCall, 0);
  const { rawKey } = runtime.creditLedger.createAccount({ label: 'contract-test', initialCredits });
  const headers = { Authorization: 'Bearer ' + rawKey, 'Idempotency-Key': 'same-key-for-different-operations' };
  // Bazaar's validator treats format as an annotation. Exercise those checks
  // against the published schema and the gateway before any payment challenge.
  for (const [index, field, value] of [
    [24, 'as_of', 'not-a-timestamp'], [25, 'contact_email', 'invalid-email'],
    [28, 'needed_by', '2026-02-30'], [34, 'artwork.rights_url', 'not-a-url'],
  ] as const) {
    const product = products.find(p => p.index === index)!;
    const body = wire(index === 34 ? product.scenarios.find(s => s.id === 'B037')!.payload : product.inputExample);
    if (index === 34) body.artwork.rights_url = value;
    else body[field] = value;
    const { routePath } = product.catalog;
    assert.equal(ajv.getValidator(byRoute.get(routePath)!.input_schema)(body).valid, false, field);
    const res = await app.request(routePath, request(body));
    assert.equal(res.status, 400, field);
    assert.ok(!res.headers.has('payment-required'));
    const error = await res.json() as { issues: { path: string }[] };
    assert.ok(error.issues.some(issue => issue.path === field));
    assert.ok(ajv.getValidator(spec.paths[routePath]!.post!.responses[400]!.content['application/json'].schema)(error).valid);
  }
  for (const product of products) {
    const { routePath, slug, creditsPerCall, inputExample } = product.catalog;
    const responses = spec.paths[routePath]!.post!.responses;
    const invalid = await app.request(routePath, request({ ...inputExample, unknown_field: true }));
    assert.equal(invalid.status, 400, slug);
    assert.ok(!invalid.headers.has('payment-required'));
    const post = () => app.request(routePath, request(inputExample, headers));
    const success = await post();
    const result = await success.json();
    assert.equal(success.status, 200, slug + ' ' + JSON.stringify(result).slice(0, 300));
    assert.equal(success.headers.get('x-credits-charged'), String(creditsPerCall));
    product.outputSchema.parse(result);
    const check = ajv.getValidator(responses[200]!.content['application/json'].schema)(result);
    assert.ok(check.valid, slug + ' ' + check.errorMessage);
    const replay = await post();
    assert.equal(replay.status, 409, slug);
    const error = await replay.json() as { error: string; charged: boolean };
    assert.equal(error.error, 'DUPLICATE_IDEMPOTENCY_KEY');
    assert.equal(error.charged, false);
    assert.ok(ajv.getValidator(responses[409]!.content['application/json'].schema)(error).valid);
  }
  assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 0);
});
