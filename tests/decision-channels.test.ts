import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { validateDiscoveryExtension, type BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import { z } from 'zod';
import { boundedArray } from '../src/core/bounded-array.js';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { executeStudioToolByName } from '../src/shells/apify-entry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { MaxFobReverseCalcInputSchema } from '../src/tools/max-fob-reverse-calc/schema.js';
import { EntityDomainConsistencyInputSchema } from '../src/tools/entity-domain-consistency/schema.js';
import { OssPackageHealthInputSchema } from '../src/tools/oss-package-health-audit/schema.js';
import { ShopifyCatalogDiffInputSchema } from '../src/tools/shopify-catalog-diff/schema.js';

process.env.LOG_SILENT = '1';
const config = loadConfig();
const failed = async (): Promise<never> => { throw new Error('offline test'); };
const runtime = createAppRuntime({
  configOverrides: {
    htsDbPath: ':memory:', ledgerDbPath: ':memory:',
    auth: { ...config.auth, required: false }, x402: { ...config.x402, enabled: false },
    llm: { ...config.llm, apiKey: '' },
  },
  rdapFetcher: failed, dnsResolver: failed, websiteProbeFetcher: failed,
  ossRegistryFetcher: failed, osvBatchFetcher: failed, shopifyCatalogFetcher: failed,
});
const app = createHttpApp(runtime);
const charges: number[] = [];
const standby = createHttpApp(runtime, { apifyChargeFn: async event => { charges.push(event.count ?? 1); } });
const tools = getStudioToolCatalog(runtime.config).filter(t => t.index >= 9 && t.index <= 12);
const prices = [3, 8, 4, 5];
const fields = ['decision', 'payment_review', 'packages', 'coverage'];
const inputs = [MaxFobReverseCalcInputSchema, EntityDomainConsistencyInputSchema, OssPackageHealthInputSchema, ShopifyCatalogDiffInputSchema];
type Schema = { properties: Record<string, unknown>; required: string[]; additionalProperties: boolean };
type Media = { content: { 'application/json': { schema: Schema; example: unknown } } };
type Operation = { operationId: string; requestBody: Media; responses: Record<'200', Media> };
type Spec = { paths: Record<string, { post: Operation }> };
type Discovery = { endpoints: Array<{ id: string; path: string; price_usd: number; credits_per_call: number;
  max_payload_bytes: number; input_schema: Schema; output_schema: Schema; sample_input: unknown }> };
type CatalogTask = { task_slug: string; credits_per_run: number; input: { tool: string; payload: Record<string, unknown> } };
type Rpc = { result: { tools: Array<{ name: string; inputSchema: Schema; outputSchema: Schema }>;
  isError?: boolean; structuredContent?: unknown; content: { text: string }[] } };
const post = (server: typeof app, route: string, data: unknown, extra = {}) => server.request(route, {
  method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...extra },
  body: JSON.stringify(data),
});
const rpc = async (server: typeof app, name?: string, payload?: unknown, headers = {}) => {
  const res = await post(server, '/mcp', {
    jsonrpc: '2.0', id: 9, method: name ? 'tools/call' : 'tools/list',
    params: name ? { name, arguments: payload } : {},
  }, headers);
  assert.equal(res.status, 200);
  return (await res.json() as Rpc).result;
};
const auth = (key: string, retry: string) => ({ Authorization: 'Bearer ' + key, 'Idempotency-Key': retry });
const localFile = (name: string) => JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const keys = (s: Schema) => Object.keys(s.properties).sort();
const ajv = new AjvJsonSchemaValidator();
const validator = (s: Schema) => ajv.getValidator(s as JsonSchemaType);

// Compare every documented property and require the exact length and order of
// sample arrays. Do not depend on assert.partialDeepStrictEqual (Node 22.13+).
function checkExample(actual: unknown, expected: unknown, path = 'response'): void {
  if (!expected || typeof expected !== 'object') return assert.equal(actual, expected, path);
  assert.ok(actual && typeof actual === 'object', path);
  assert.equal(Array.isArray(actual), Array.isArray(expected), path);
  if (Array.isArray(actual) && Array.isArray(expected)) assert.equal(actual.length, expected.length, path);
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(Object.hasOwn(actual, key), path + '.' + key);
    checkExample((actual as Record<string, unknown>)[key], value, path + '.' + key);
  }
}

describe('UnitCostLab #9–12 decisions across REST, MCP, Monid and Apify', () => {
  after(() => runtime.close());

  it('makes all four decisions discoverable, validates the published examples and runs the sample payloads', async () => {
    const spec = await (await app.request('/openapi.json')).json() as Spec;
    const manifest = await (await app.request('/monid-connector.json')).json() as Discovery;
    const actor: Spec = localFile('.actor/web_server_openapi.json');
    const advertised = (await rpc(app)).tools;
    assert.deepEqual(tools.map(t => t.creditsPerCall), prices);
    for (const [i, t] of tools.entries()) {
      const operation = spec.paths[t.routePath]!.post;
      const saved = actor.paths[t.routePath]!.post;
      const req = operation.requestBody.content['application/json'];
      const res = operation.responses['200'].content['application/json'];
      const endpoint = manifest.endpoints.find(e => e.id === t.mcpName)!;
      const mcp = advertised.find(x => x.name === t.mcpName)!;
      assert.equal(operation.operationId, t.mcpName);
      assert.equal(endpoint.path, t.routePath);
      assert.equal(endpoint.credits_per_call, t.creditsPerCall);
      assert.equal(endpoint.max_payload_bytes, t.maxPayloadBytes);
      assert.equal(endpoint.price_usd, prices[i]! / 100);
      assert.deepEqual(endpoint.sample_input, t.inputExample);
      assert.deepEqual(req.example, t.inputExample);
      assert.deepEqual(saved.requestBody, operation.requestBody);
      assert.deepEqual(saved.responses['200'].content, operation.responses['200'].content);
      for (const source of [req.schema, endpoint.input_schema, mcp.inputSchema]) {
        assert.equal(source.additionalProperties, false);
        assert.deepEqual(keys(source), keys(req.schema));
        const validate = validator(source);
        const valid = validate(t.inputExample);
        assert.ok(valid.valid, t.mcpName + ' input ' + valid.errorMessage);
        assert.equal(validate({ ...t.inputExample, unexpected: true }).valid, false);
      }
      const response = await post(app, t.routePath, req.example);
      assert.equal(response.status, 200, t.mcpName);
      assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000');
      const body = await response.json();
      const result = await rpc(app, t.mcpName, req.example);
      assert.ok(!result.isError, result.content[0]?.text);
      const task = await executeStudioToolByName(runtime, t.mcpName, t.inputExample);
      assert.ok(task.responseBytes <= 3072);
      for (const source of [res.schema, endpoint.output_schema, mcp.outputSchema]) {
        assert.deepEqual(keys(source), keys(res.schema));
        assert.ok(source.required.includes(fields[i]!));
        const validate = validator(source);
        for (const value of [res.example, body, result.structuredContent, task.output]) {
          const valid = validate(value);
          assert.ok(valid.valid, t.mcpName + ' output ' + valid.errorMessage);
        }
        assert.ok(task.output && typeof task.output === 'object');
        const incomplete: Record<string, unknown> = { ...task.output };
        delete incomplete[fields[i]!];
        assert.equal(validate(incomplete).valid, false);
      }
    }
  });

  it('keeps both original tasks per tool and checks every additional scenario against the catalog', () => {
    const originals = [
      ['amazon-fba-target-margin-max-fob-solver', 'china-supplier-moq-quote-negotiation-benchmark'],
      ['b2b-payee-email-rdap-domain-age-audit', 'vendor-dns-spf-dmarc-sanctions-precheck'],
      ['coding-agent-npm-slopsquat-osv-license-gate', 'pypi-dependency-cve-copyleft-ci-audit'],
      ['shopify-competitor-price-promo-stockout-diff', 'shopify-live-catalog-snapshot-extractor'],
    ];
    const tasks: CatalogTask[] = localFile('ops/apify-matrix/public-tasks.json').tasks;
    for (const [i, t] of tools.entries()) {
      const selected = tasks.filter(v => v.input.tool === t.mcpName);
      const slugs = selected.map(v => v.task_slug);
      assert.deepEqual(slugs.sort(), t.scenarios.map(s => 'ucl-' + s.taskSlug).sort());
      assert.equal(new Set(slugs).size, selected.length);
      const original = selected.filter(v => originals[i]!.some(s => 'ucl-' + s === v.task_slug));
      assert.equal(original.length, 2);
      assert.notDeepEqual(original[0]!.input.payload, original[1]!.input.payload);
      for (const scenario of t.scenarios) {
        const task = selected.find(v => v.task_slug === 'ucl-' + scenario.taskSlug)!;
        assert.equal(task.credits_per_run, prices[i]);
        assert.deepEqual(task.input.payload, scenario.payload ?? { ...t.inputExample, ...scenario.inputOverride });
        inputs[i]!.parse(task.input.payload);
      }
    }
  });

  it('rejects excess array lengths before visiting items or charging for any of the four requests', async () => {
    let visited = 0;
    const small = boundedArray(z.number().transform(v => { visited++; return v; }), 2);
    assert.equal(small.safeParse([1, 2, 3]).success, false);
    assert.equal(visited, 0);
    assert.deepEqual(small.parse([1, 2]), [1, 2]);
    assert.equal(visited, 2);
    const neverVisit = (length: number) => Object.defineProperty(Array(length), 0, {
      get() { return assert.fail('Oversized nested array accessed before the length check'); },
    });
    assert.equal(EntityDomainConsistencyInputSchema.safeParse({
      ...tools[1]!.inputExample, spf_snapshot: neverVisit(17),
    }).success, false);
    assert.equal(EntityDomainConsistencyInputSchema.safeParse({
      ...tools[1]!.inputExample, brand_watch: { authorized: [], observed: neverVisit(11) },
    }).success, false);
    for (const languages of [[], [{ name: 'JS', version: '1', official_notes: true }], neverVisit(3)]) {
      assert.equal(OssPackageHealthInputSchema.safeParse({
        ...tools[2]!.inputExample, release_checks: { as_of: '2026-12-18', sdk_feature: { feature: 'bulk', languages } },
      }).success, false);
    }
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'size-guard', initialCredits: 20 });
    const tooMany = [
      { supplier_quotes: Array(7).fill({ moq: 1000, quoted_fob_usd: 5 }) },
      { claimed_certifications: Array(11).fill('ISO') },
      { packages: Array(11).fill((tools[2]!.inputExample.packages as object[])[0]) },
      { current_products: [{ handle: 'lamp', title: 'Lamp', variants: Array(51).fill({ price: 20 }) }] },
    ];
    for (const [i, t] of tools.entries()) {
      const data = { ...t.inputExample, ...tooMany[i] };
      assert.equal((await post(app, t.routePath, data, auth(rawKey, 'limit'))).status, 400);
      assert.equal((await rpc(app, t.mcpName, data, auth(rawKey, 'limit'))).isError, true);
    }
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 20);
  });

  it('accepts real Storefront cursors and replays decimal prices through public schemas and MCP', async () => {
    const t = tools[3]!;
    const schema = (await rpc(app)).tools.find(e => e.name === t.mcpName)!.inputSchema;
    const api: Spec = localFile('.actor/web_server_openapi.json');
    const request = api.paths[t.routePath]!.post.requestBody.content['application/json'].schema;
    const pageInfo = { hasNextPage: false, hasPreviousPage: false, startCursor: 'a', endCursor: 'b' };
    const products = (amount: string) => ({
      __typename: 'ProductConnection', pageInfo, edges: [{ cursor: 'p', node: {
        __typename: 'Product', id: 'gid://shopify/Product/1', handle: 'lamp', title: 'Lamp',
        variants: { pageInfo, edges: [{ cursor: 'v', node: {
          id: 'gid://shopify/ProductVariant/2', availableForSale: true,
          price: { __typename: 'MoneyV2', amount, currencyCode: 'USD' },
        } }] },
      } }],
    });
    const first = { current_products: products('25.99'), include_compact_snapshot: true };
    const saved = (await rpc(app, t.mcpName, first)).structuredContent as {
      compact_current_snapshot: unknown[]; current_context: { complete: boolean };
    };
    assert.ok(saved.current_context.complete);
    assert.doesNotMatch(JSON.stringify(saved), /cursor|__typename/i);
    const replay = {
      baseline_products: saved.compact_current_snapshot, baseline_context: saved.current_context,
      current_products: products('19.99'),
    };
    for (const source of [schema, request]) {
      const check = validator(source);
      assert.ok(check(first).valid);
      assert.ok(check(replay).valid);
    }
    const out = (await rpc(app, t.mcpName, replay)).structuredContent as {
      price_changes: { delta_amount: number }[]; coverage: { matched_variants: number };
    };
    assert.equal(out.coverage.matched_variants, 1);
    assert.equal(out.price_changes[0]?.delta_amount, -6);
    const tooPrecise = [{ handle: 'lamp', title: 'Lamp', variants: [{ price: 19.99999 }] }];
    assert.equal((await post(app, t.routePath, { ...first, current_products: tooPrecise })).status, 400);
  });

  it('uses one prepaid operation per tool across transports in both directions', async () => {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'roundtrip', initialCredits: 40 });
    for (const [i, t] of tools.entries()) {
      const first = auth(rawKey, 'one-order');
      const res = await post(app, t.routePath, t.inputExample, first);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('x-credits-charged'), String(prices[i]));
      assert.equal((await rpc(app, t.mcpName, t.inputExample, first)).isError, true);
      assert.equal((await post(app, t.routePath, t.inputExample, first)).status, 409);
      const second = auth(rawKey, 'another-order');
      assert.ok(!(await rpc(app, t.mcpName, t.inputExample, second)).isError);
      assert.equal((await post(app, t.routePath, t.inputExample, second)).status, 409);
    }
    const summary = runtime.creditLedger.getAccountSummaryByRawKey(rawKey)!;
    assert.equal(summary.totalConsumed, 40);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 0);
  });

  it('keeps complete Bazaar request contracts under 8 KiB and runs the actual x402 examples', async () => {
    const network = 'eip155:8453' as const;
    const payer = '0x1111111111111111111111111111111111111111';
    const payTo = '0x2222222222222222222222222222222222222222';
    const rt = createAppRuntime({ configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: 'https://api.unitcostlab.com',
      auth: { ...config.auth, required: true }, llm: { ...config.llm, apiKey: '' },
      x402: { ...config.x402, enabled: true, network, payTo },
    } });
    let settled = 0;
    try {
      const gate = createHttpApp(rt, { x402FacilitatorClient: {
        async verify() { return { isValid: true, payer }; },
        async getSupported() {
          return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
        },
        async settle() { settled++; return { success: true, transaction: '0xf00', network, payer }; },
      } });
      for (const [i, t] of tools.entries()) {
        const challenge = await post(gate, t.routePath, t.inputExample);
        assert.equal(challenge.status, 402);
        const header = challenge.headers.get('payment-required')!;
        assert.ok(header.length < 8192, t.mcpName + ' x402 header bytes: ' + header.length);
        const { accepts, resource, extensions } = JSON.parse(Buffer.from(header, 'base64').toString());
        const ext: BodyDiscoveryExtension = extensions.bazaar;
        const { info } = ext;
        const check = (body: Record<string, unknown>) => validateDiscoveryExtension({
          ...ext, info: { ...info, input: { ...info.input, body } },
        }).valid;
        assert.equal(accepts[0].amount, String(prices[i]! * 10000));
        assert.ok(check(info.input.body) && check(t.inputExample));
        assert.equal(check({ ...t.inputExample, typo: true }), false);
        if (t.index === 11) {
          const language = (name: string) => ({ name, version: '1.0', official_notes: true });
          const sdk = (...languages: unknown[]) => ({
            ...t.inputExample, release_checks: {
              as_of: '2026-12-18', sdk_feature: { feature: 'bulk_export', languages },
            },
          });
          assert.ok(check(sdk(language('JS'), language('Python'))));
          assert.equal(check(sdk(language('JS'))), false);
          assert.equal(check(sdk(language('JS'), {})), false);
        }
        if (t.index === 12) {
          const snapshot = (amount: string) => ({
            nodes: [{ id: '1', handle: 'lamp', title: 'Lamp', variants: {
              edges: [{ node: { id: '2', price: { amount, currencyCode: 'USD' } } }],
            } }],
          });
          assert.ok(check({ baseline_products: snapshot('19'), current_products: snapshot('15') }));
          assert.equal(check({ baseline_products: snapshot('19'), current_products: snapshot('$15') }), false);
          assert.equal(check({ current_products: snapshot('15') }), false);
        }
        const payment = { x402Version: 2, accepted: accepts[0], resource, payload: {} };
        const signature = { 'payment-signature': Buffer.from(JSON.stringify(payment)).toString('base64') };
        const res = await post(gate, t.routePath, info.input.body, signature);
        assert.equal(res.status, 200);
        checkExample(await res.json(), info.output!.example);
        assert.equal(settled, i + 1);
      }
    } finally {
      rt.close();
    }
  });

  it('never bills typos, source failures or oversize requests, and charges the right PPE counts on success', async () => {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'errors', initialCredits: 50 });
    const headers = auth(rawKey, 'fix-and-retry');
    const start = charges.length;
    for (const t of tools) {
      const invalid = { ...t.inputExample, typo_in_request: true };
      assert.equal((await post(app, t.routePath, invalid, headers)).status, 400);
      assert.equal((await rpc(standby, t.mcpName, invalid)).isError, true);
    }
    for (const [index, data] of [
      [1, { website_domain: 'example.com', claimed_entity_name: 'Example Ltd', require_live_evidence: true }],
      [2, { packages: [{ name: 'pydantic', ecosystem: 'pypi' }] }],
      [3, { store_domain: 'store.example' }],
    ] as const) {
      const t = tools[index]!;
      assert.equal((await post(app, t.routePath, data, headers)).status, 503);
      assert.equal((await post(standby, t.routePath, data)).status, 503);
      assert.equal((await rpc(standby, t.mcpName, data)).isError, true);
    }
    assert.equal((await post(app, tools[3]!.routePath, { data: 'x'.repeat(128 * 1024) }, headers)).status, 413);
    assert.equal(charges.length, start);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 50);
    for (const t of tools) assert.ok(!(await rpc(standby, t.mcpName, t.inputExample)).isError);
    assert.deepEqual(charges.slice(start), prices);
  });

  it('keeps the original 6 KiB OSS limit and only bills an explicitly extended batch after success', async () => {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'large-batch', initialCredits: 4 });
    const headers = auth(rawKey, 'dependency-batch');
    const tool = tools[2]!;
    const risk = (tool.inputExample.packages as Record<string, unknown>[])[1]!;
    const input = { include_live_lookup: false, packages: Array.from({ length: 10 }, (_, i) => ({
      ...risk, name: 'synthetic-deprecated-release-' + i,
    })) };
    const blocked = await post(app, tool.routePath, input, headers);
    assert.equal(blocked.status, 413);
    assert.match(await blocked.text(), /extended_report/);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 4);
    const response = await post(app, tool.routePath, { ...input, extended_report: true }, headers);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.ok(Buffer.byteLength(body) > 6144 && Buffer.byteLength(body) <= 16384);
    assert.equal(JSON.parse(body).summary.blocked, 10);
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 0);
  });

  it('rejects invalid upstream decisions before any ledger or PPE event', async t => {
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'broken-output', initialCredits: 20 });
    const start = charges.length;
    const broken = async () => ({ output: { meta: { latency_ms: 1 } }, responseBytes: 25, upstreamCostUsd: 0 });
    t.mock.method(runtime.maxFobReverseCalcService, 'evaluate', broken);
    t.mock.method(runtime.entityDomainConsistencyService, 'check', broken);
    t.mock.method(runtime.ossPackageHealthAuditService, 'audit', broken);
    t.mock.method(runtime.shopifyCatalogDiffService, 'diff', broken);
    for (const tool of tools) {
      assert.equal((await post(app, tool.routePath, tool.inputExample, auth(rawKey, 'malformed-engine'))).status, 503);
      assert.equal((await rpc(standby, tool.mcpName, tool.inputExample)).isError, true);
      await assert.rejects(executeStudioToolByName(runtime, tool.mcpName, tool.inputExample));
    }
    assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 20);
    assert.equal(charges.length, start);
  });
});
