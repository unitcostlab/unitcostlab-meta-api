import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { PACKAGING_CLIFF_SEO_METADATA, PackagingFeeCliffInputBaseSchema } from '../src/tools/packaging-fee-cliff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA, UsComplianceGuardInputSchema } from '../src/tools/us-compliance-guard/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA, ChinaSupplierAuditInputBaseSchema } from '../src/tools/china-supplier-audit/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA, CertLabVerifyInputBaseSchema } from '../src/tools/cert-lab-verify/schema.js';

process.env.LOG_SILENT = '1';
const tools = [
  [PACKAGING_CLIFF_SEO_METADATA, PackagingFeeCliffInputBaseSchema.shape],
  [COMPLIANCE_GUARD_SEO_METADATA, UsComplianceGuardInputSchema.shape],
  [SUPPLIER_AUDIT_SEO_METADATA, ChinaSupplierAuditInputBaseSchema.shape],
  [CERT_LAB_VERIFY_SEO_METADATA, CertLabVerifyInputBaseSchema.shape],
] as const;
type Shape = { properties: Record<string, unknown> };
type Path = { post: { requestBody: { content: { 'application/json': { schema: Shape } } } } };
type Call = { result: { tools?: Array<{ name: string; inputSchema: Shape }>; isError?: boolean; structuredContent?: unknown } };
const fields = (path: Path) => Object.keys(path.post.requestBody.content['application/json'].schema.properties).sort();

describe('UnitCostLab #2–5 distribution and zero-charge failures', () => {
  const runtime = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:' },
    precisionRecallFetcher: async () => null,
    tradeSignalFetcher: async () => { throw new Error('Unavailable'); },
    fda510kFetcher: async () => { throw new Error('Unavailable'); },
  });
  after(() => runtime.close());
  const app = createHttpApp(runtime);
  const charges: number[] = [];
  const standby = createHttpApp(runtime, { apifyChargeFn: async e => { charges.push(e.count ?? 1); } });
  const mcp = async (method: string, params: object) => {
    const res = await standby.request('/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    assert.equal(res.status, 200);
    return (await res.json() as Call).result;
  };

  it('publishes the same field set and prices in OpenAPI, Monid, MCP and Apify', async () => {
    const actor = JSON.parse(readFileSync(new URL('../.actor/web_server_openapi.json', import.meta.url), 'utf8'));
    const spec = await (await app.request('/openapi.json')).json() as { paths: Record<string, Path> };
    const connector = await (await app.request('/monid-connector.json')).json() as {
      endpoints: Array<{ path: string; input_schema: Shape; price_usd: number; credits_per_call: number; max_payload_bytes: number }>;
    };
    const list = await mcp('tools/list', {});
    for (const [tool, shape] of tools) {
      const keys = Object.keys(shape).sort();
      const endpoint = connector.endpoints.find(e => e.path === tool.routePath)!;
      assert.deepEqual(fields(spec.paths[tool.routePath]!), keys);
      assert.deepEqual(fields(actor.paths[tool.routePath]), keys);
      assert.deepEqual(Object.keys(endpoint.input_schema.properties).sort(), keys);
      assert.deepEqual(Object.keys(list.tools!.find(t => t.name === tool.mcpName)!.inputSchema.properties).sort(), keys);
      assert.equal(endpoint.max_payload_bytes, 3072);
      assert.equal(endpoint.price_usd, tool.priceUsd);
      assert.equal(endpoint.credits_per_call, tool.creditsPerCall);
    }
    assert.deepEqual(charges, []);
  });

  it('runs the four standard calls through MCP with one post-success charge each', async () => {
    const start = charges.length;
    for (const [tool] of tools) {
      const result = await mcp('tools/call', {
        name: tool.mcpName, arguments: tool === COMPLIANCE_GUARD_SEO_METADATA
          ? { ...tool.inputExample, include_cpsc_recalls: false } : tool.inputExample,
      });
      assert.ok(!result.isError && result.structuredContent);
      assert.ok(Buffer.byteLength(JSON.stringify(result.structuredContent)) <= 3072);
    }
    assert.deepEqual(charges.slice(start), [12, 12, 24, 24]);
    const ppe = JSON.parse(readFileSync(new URL('../.actor/pay_per_event.json', import.meta.url), 'utf8')) as {
      events: Array<{ eventName: string; eventPriceUsd: number }>;
    };
    const event = ppe.events.find(e => e.eventName === APIFY_PPE_EVENT_NAME);
    assert.ok(event);
    assert.deepEqual(charges.slice(start).map(n => n * event.eventPriceUsd), [0.12, 0.12, 0.24, 0.24]);
  });

  it('charges prepaid REST calls exactly the advertised USD price in credits', async () => {
    const acct = runtime.creditLedger.createAccount({ label: 'four-prices', initialCredits: 120 });
    const prices = [0.12, 0.12, 0.24, 0.24];
    let remaining = 120;
    for (const [i, [tool]] of tools.entries()) {
      const payload = tool === COMPLIANCE_GUARD_SEO_METADATA
        ? { ...tool.inputExample, include_cpsc_recalls: false } : tool.inputExample;
      const res = await app.request(tool.routePath, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + acct.rawKey },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 200);
      assert.equal(tool.priceUsd, prices[i]);
      assert.equal(tool.creditsPerCall * CREDIT_UNIT_USD, prices[i]);
      assert.equal(res.headers.get('x-credits-charged'), String(tool.creditsPerCall));
      remaining -= tool.creditsPerCall;
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, remaining);
    }
  });

  it('leaves prepaid credit and Apify event counts untouched for invalid jobs or a failed requested source', async () => {
    const acct = runtime.creditLedger.createAccount({ label: 'test-4', initialCredits: 120 });
    const start = charges.length;
    for (const [tool, body, status] of [
      [PACKAGING_CLIFF_SEO_METADATA, { ...PACKAGING_CLIFF_SEO_METADATA.inputExample, unit_weight_lb: 1 }, 400],
      [COMPLIANCE_GUARD_SEO_METADATA, { product_description: 'Rechargeable car toy', include_cpsc_recalls: true }, 503],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', include_trade_signals: true }, 503],
      [CERT_LAB_VERIFY_SEO_METADATA, { product_type: 'Medical device', ul_standard: 'UL 1642', fda_510k_number: 'K193632' }, 503],
    ] as const) {
      const res = await app.request(tool.routePath, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + acct.rawKey },
        body: JSON.stringify(body),
      });
      assert.equal(res.status, status, tool.routePath);
      assert.equal(res.headers.get('x-credits-charged'), null);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 120);
      const failed = await mcp('tools/call', { name: tool.mcpName, arguments: body });
      assert.equal(failed.isError, true, tool.mcpName);
    }
    assert.equal(charges.length, start);
  });
});
