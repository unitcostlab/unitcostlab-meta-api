import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { loadConfig } from '../src/config.js';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { computePortalShowcase } from '../src/portal/presets.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { PACKAGING_CLIFF_SEO_METADATA, PackagingFeeCliffInputBaseSchema, PackagingFeeCliffInputSchema } from '../src/tools/packaging-fee-cliff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA, UsComplianceGuardInputSchema } from '../src/tools/us-compliance-guard/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA, ChinaSupplierAuditInputBaseSchema, ChinaSupplierAuditInputSchema } from '../src/tools/china-supplier-audit/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA, CertLabVerifyInputBaseSchema, CertLabVerifyInputSchema } from '../src/tools/cert-lab-verify/schema.js';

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
const quote = {
  channel: 'ups_ground', current_fee_usd: 19.99, target_fee_usd: 12.29,
  target_outer_mm: { length: 340.7, width: 285, height: 90.3 },
};
const parcel = { length_cm: 36, width_cm: 30, height_cm: 10, unit_weight_kg: 1, channels: ['ups_ground'] };
const seller = { supplier_name: 'Sample Retail Ltd.' };
const listing = { listing_id: 'A', active: true, brand: 'ExampleCo', model: 'RB-30', lot: 'A23' };
const recallComparison = {
  product_description: 'Example safety rail', brand: 'ExampleCo', model: 'RB-30', lot_code: 'A23',
  include_cpsc_recalls: false,
  recall_watch: { notice_ref: 'demo-001', listings: [listing, { ...listing, listing_id: 'B', lot: 'B23' }] },
};
const deviceComparison = {
  product_type: 'Digital thermometer', product_model: 'FT-02', fda_510k_number: 'K000001',
  include_live_fda_lookup: false,
  device_record: { number: 'K000001', models: ['FT-01'], status: 'CLEARED' },
};
const badListing = { ...recallComparison, recall_watch: {
  ...recallComparison.recall_watch, listings: [{ ...listing, lot_number: 'A23' }],
} };
const badRecord = { ...deviceComparison, device_record: { ...deviceComparison.device_record, model: 'FT-02' } };

describe('UnitCostLab #2–5 distribution and zero-charge failures', () => {
  const runtime = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:' },
    precisionRecallFetcher: async () => null,
    tradeSignalFetcher: async () => { throw new Error('Unavailable'); },
    registrationFetcher: async () => new Response('Unavailable', { status: 503 }),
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
    const validator = new AjvJsonSchemaValidator();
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
      const example = tool === PACKAGING_CLIFF_SEO_METADATA ? { ...parcel, merchant_quotes: [quote] }
        : tool === SUPPLIER_AUDIT_SEO_METADATA ? { ...seller, owners: [{ name: 'Sample Holding', share_pct: 19.99 }] }
        : tool.inputExample;
      for (const schema of [
        spec.paths[tool.routePath]!.post.requestBody.content['application/json'].schema,
        actor.paths[tool.routePath].post.requestBody.content['application/json'].schema,
        endpoint.input_schema,
        list.tools!.find(t => t.name === tool.mcpName)!.inputSchema,
      ]) {
        const gate = validator.getValidator(schema as JsonSchemaType);
        const valid = gate(example);
        assert.ok(valid.valid, tool.routePath + ' ' + valid.errorMessage);
        assert.equal(gate({ ...example, typo_in_material: true }).valid, false);
        if (tool === PACKAGING_CLIFF_SEO_METADATA) {
          assert.equal(gate({ ...example, min_inner_mm: { length: 100, width: 20, height: 20, depth: 40 } }).valid, false);
        } else if (tool === COMPLIANCE_GUARD_SEO_METADATA) {
          assert.equal(gate(recallComparison).valid, true);
          assert.equal(gate(badListing).valid, false);
        } else if (tool === CERT_LAB_VERIFY_SEO_METADATA) {
          assert.equal(gate(deviceComparison).valid, true);
          assert.equal(gate(badRecord).valid, false);
        }
      }
    }
    assert.deepEqual(charges, []);
  });

  it('keeps customer-supplied comparisons separate from official CPSC and FDA lookups', async () => {
    const start = charges.length;
    const run = async (name: string, args: object) => {
      const result = await mcp('tools/call', { name, arguments: args });
      assert.ok(!result.isError && result.structuredContent);
      assert.ok(Buffer.byteLength(JSON.stringify(result.structuredContent)) <= 3072);
      return result.structuredContent;
    };
    const guard = await run(COMPLIANCE_GUARD_SEO_METADATA.mcpName, recallComparison) as {
      recall_screening: { queried: boolean }; caller_notice_check: { listings: object[] };
      decision: { action: string }; risk_level: string;
    };
    assert.equal(guard.recall_screening.queried, false);
    assert.deepEqual(guard.caller_notice_check.listings, [
      { listing_id: 'A', action: 'VERIFY_NOTICE' }, { listing_id: 'B', action: 'OTHER_LOT' },
    ]);
    assert.equal(guard.decision.action, 'REVIEW');
    assert.equal(guard.risk_level, 'MEDIUM');
    const cert = await run(CERT_LAB_VERIFY_SEO_METADATA.mcpName, deviceComparison) as {
      fda_verification: { queried: boolean }; caller_device_check: string; risk_level: string; verdict: string;
    };
    assert.equal(cert.fda_verification.queried, false);
    assert.equal(cert.caller_device_check, 'MODEL_NOT_LISTED');
    assert.equal(cert.risk_level, 'MEDIUM');
    assert.equal(cert.verdict, 'MANUAL_VERIFY_REQUIRED');
    assert.deepEqual(charges.slice(start), [12, 24]);
  });

  it('preserves every listing decision when long UTF-8 IDs compete with a certificate hold', async () => {
    const ids = Array.from({ length: 8 }, (_, index) => '货'.repeat(47) + index);
    const input = UsComplianceGuardInputSchema.parse({
      ...recallComparison, product_description: 'Wooden toy for children', target_audience: 'children_under_12',
      material_change: 'manufacturer', listing_title: 'FDA Approved and kills bacteria',
      recall_watch: { notice_ref: '召'.repeat(64), listings: ids.map((listing_id, index) => ({
        ...listing, listing_id, active: index !== 0, lot: index === 1 ? 'B23' : 'A23',
      })) },
    });
    const { output, responseBytes } = await runtime.complianceGuardService.checkForBilling(input);
    assert.ok(responseBytes <= 3072);
    assert.equal(output.decision.action, 'HOLD_CERTIFICATE');
    assert.equal(output.risk_level, 'HIGH');
    assert.equal(output.caller_notice_check?.notice_ref, input.recall_watch!.notice_ref);
    assert.deepEqual(output.caller_notice_check?.listings, ids.map((_, listing_index) => ({
      listing_index, action: listing_index === 0 ? 'INACTIVE' : listing_index === 1 ? 'OTHER_LOT' : 'VERIFY_NOTICE',
    })));
  });

  it('does not demote stronger evidence or equate a caller device record with an FDA finding', async () => {
    const record = { ...deviceComparison.device_record, product_code: 'FLL' };
    for (const [changes, result, severity] of [
      [{ number: 'K000002' }, 'NUMBER_CONFLICT', 'HIGH'],
      [{ product_code: 'ABC' }, 'PRODUCT_CODE_CONFLICT', 'HIGH'],
      [{ status: 'EXEMPT' }, 'REVIEW_EXEMPTION', 'MEDIUM'],
      [{ status: 'UNKNOWN' }, 'NEED_EVIDENCE', 'MEDIUM'],
      [{ models: ['FT-02'] }, 'MATCH_ON_SUPPLIED_FIELDS', 'LOW'],
    ] as const) {
      const input = CertLabVerifyInputSchema.parse({
        ...deviceComparison, fda_product_code: 'FLL', device_record: { ...record, ...changes },
      });
      const { output } = await runtime.certLabVerifyService.verify(input);
      assert.equal(output.caller_device_check, result);
      assert.equal(output.fda_verification.queried, false);
      assert.equal(output.risk_level, severity);
      assert.equal(output.verdict, severity === 'HIGH' ? 'HIGH_RISK_SCOPE_OR_MISMATCH' : 'MANUAL_VERIFY_REQUIRED');
    }
  });

  it('accepts cent amounts, tenths of a millimetre and hundredths of a percentage point without rounding inputs', async () => {
    const start = charges.length;
    for (const [tool, args] of [
      [PACKAGING_CLIFF_SEO_METADATA, { ...parcel, merchant_quotes: [quote] }],
      [SUPPLIER_AUDIT_SEO_METADATA, { ...seller, owners: [{ name: 'Sample Holding', share_pct: 19.99 }] }],
    ] as const) {
      const result = await mcp('tools/call', { name: tool.mcpName, arguments: args });
      assert.ok(!result.isError && result.structuredContent);
    }
    assert.deepEqual(charges.slice(start), [12, 24]);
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

  it('keeps public task examples independent of unrelated products and measurement units', () => {
    const tasks = JSON.parse(readFileSync(new URL('../ops/apify-matrix/public-tasks.json', import.meta.url), 'utf8')).tasks as
      Array<{ input: { tool: string; payload: Record<string, unknown> } }>;
    const parsers = [PackagingFeeCliffInputSchema, UsComplianceGuardInputSchema, ChinaSupplierAuditInputSchema, CertLabVerifyInputSchema];
    for (const [i, [tool]] of tools.entries()) {
      const examples = tasks.filter(t => t.input.tool === tool.mcpName);
      assert.ok(examples.length >= 2);
      for (const { input: { payload } } of examples) {
        parsers[i]!.parse(payload);
        if (payload.fda_udi_di) assert.equal(payload.ul_standard, undefined);
        if (payload.material_change) assert.equal(payload.upc, undefined);
      }
    }
  });

  it('keeps the public decision examples aligned with actual fees, compacted findings and manual checks', async () => {
    const { workbenchPresets, matrix } = await computePortalShowcase(runtime);
    const card = (key: string) => workbenchPresets.find(p => p.id === key)!;
    const box = card('packaging-cliff');
    const result = matrix.packaging.output;
    const lane = result.channels.find(c => c.channel === result.best_action.best_channel)!;
    const cents = box.rulerSegments.map(s => Math.round(Number(s.legend.split('$')[1]) * 100));
    assert.equal(cents.reduce((n, c) => n + c, 0), Math.round(lane.current_fee_usd * 100));
    assert.equal(result.best_action.first_year_net_usd, 19320);
    assert.equal(result.best_action.break_even_units, 702);
    assert.equal(box.kpis[0].value, '$19,320');
    const compliance = card('compliance-guard');
    const guard = matrix.compliance.output;
    assert.equal(compliance.kpis[2].value, String(guard.mandatory_documents.length + (guard.omitted?.documents.length ?? 0)));
    for (const code of [...(guard.omitted?.documents ?? []), ...(guard.omitted?.warnings ?? [])]) {
      assert.ok(compliance.stripText.includes(code), code);
    }
    assert.ok(compliance.calloutText.includes('skipped'));
    assert.equal(card('supplier-audit').kpis[0].value, 'HOLD');
    assert.equal(card('supplier-audit').kpis[0].tone, 'claret');
    assert.deepEqual(matrix.supplier.output.payment_review.different_names, ['beneficiary']);
    assert.match(card('cert-lab-verify').calloutText, /UL and FCC directories/);
    assert.doesNotMatch(card('cert-lab-verify').stripText, /FRAUD|SANCTIONS CLEAR/);
    const decisions = ['factory_outer_mm', 'decision.action', 'payment_review.action', 'fda_verification.recall.status'];
    for (const [i, [tool]] of tools.entries()) {
      const field = decisions[i]!;
      for (const accept of ['text/html', 'text/markdown']) {
        const page = await app.request('/tools/' + tool.routePath.slice(4), { headers: { Accept: accept } });
        assert.equal(page.status, 200);
        const text = await page.text();
        assert.ok(text.includes(field), field);
        assert.ok(text.includes('Idempotency-Key'));
      }
    }
  });

  it('publishes matching cURL, TypeScript, MCP and free Monid snippets for each paid example', async () => {
    const html = await (await app.request('/', { headers: { Accept: 'text/html' } })).text();
    const raw = html.match(/<script id="portal-presets-data" type="application\/json">([^<]+)<\/script>/);
    assert.ok(raw?.[1]);
    const { purchaseSnippets, liveDefaults } = JSON.parse(raw[1]);
    for (const [tool] of tools) {
      const code = purchaseSnippets[tool.routePath];
      const input = liveDefaults[tool.routePath].payload;
      assert.equal(liveDefaults[tool.routePath].credits, tool.creditsPerCall);
      assert.ok(code.curl.code.includes(tool.routePath + ' '));
      assert.ok(code.curl.code.includes("--data-raw '" + JSON.stringify(input) + "'"));
      assert.ok(code.ts.code.includes(tool.routePath));
      assert.ok(code.ts.code.includes('JSON.stringify(' + JSON.stringify(input) + ')'));
      for (const client of [code.curl, code.ts]) {
        assert.match(client.code, /Idempotency-Key/);
        assert.doesNotMatch(client.code, /ama_live_/);
      }
      assert.deepEqual(JSON.parse(code.mcp.code).params, { name: tool.mcpName, arguments: input });
      assert.ok(code.monid.code.includes('/monid-connector.json') && code.monid.code.includes(tool.mcpName));
      assert.doesNotMatch(code.monid.code, /POST|Bearer/);
    }
  });

  it('debits each tool once across prepaid REST and HTTP MCP retries including the final credit', async () => {
    const acct = runtime.creditLedger.createAccount({ label: 'four-retries', initialCredits: 72 });
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + acct.rawKey, 'Idempotency-Key': 'purchase-check-007' };
    let remaining = 72;
    for (const [tool] of tools) {
      const payload = tool === COMPLIANCE_GUARD_SEO_METADATA ? { ...tool.inputExample, include_cpsc_recalls: false } : tool.inputExample;
      const run = () => app.request(tool.routePath, { method: 'POST', headers, body: JSON.stringify(payload) });
      const results = await Promise.all([run(), run()]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409], tool.routePath);
      const duplicate = results.find(r => r.status === 409)!;
      assert.equal((await duplicate.json() as { charged: boolean }).charged, false);
      const retry = await app.request('/mcp', { method: 'POST', headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool.mcpName, arguments: payload } }) });
      assert.equal(retry.status, 200);
      const result = (await retry.json() as { result: { isError: boolean; content: Array<{ text: string }> } }).result;
      assert.equal(result.isError, true);
      const mcpDuplicate = JSON.parse(result.content[0]!.text);
      assert.equal(mcpDuplicate.error, 'DUPLICATE_IDEMPOTENCY_KEY');
      assert.equal(mcpDuplicate.charged, false);
      remaining -= tool.creditsPerCall;
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, remaining);
    }
  });

  it('gives REST and MCP the same retry time in seconds without losing the prepaid duplicate check', async t => {
    const limited = createAppRuntime({ configOverrides: {
      ledgerDbPath: ':memory:', rateLimit: { maxHits: 1, windowMs: 2500, maxBuckets: 100 },
    } });
    t.after(() => limited.close());
    const api = createHttpApp(limited);
    const account = limited.creditLedger.createAccount({ label: 'limited-four', initialCredits: 24 });
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + account.rawKey, 'Idempotency-Key': 'same-parcel-on-retry' };
    const rest = () => api.request(PACKAGING_CLIFF_SEO_METADATA.routePath, {
      method: 'POST', headers, body: JSON.stringify(parcel),
    });
    const mcpRetry = () => api.request('/mcp', { method: 'POST', headers, body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: PACKAGING_CLIFF_SEO_METADATA.mcpName, arguments: parcel },
    }) });
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    assert.equal((await rest()).status, 200);
    for (const [request, seconds] of [[rest, 3], [mcpRetry, 2]] as const) {
      const response = await request();
      assert.equal(response.status, 429);
      assert.equal(response.headers.get('retry-after'), String(seconds));
      assert.equal(response.headers.get('x-ratelimit-remaining'), '0');
      assert.equal(response.headers.get('x-credits-charged'), null);
      assert.deepEqual(await response.json(), { error: 'RATE_LIMIT_EXCEEDED', retry_after_seconds: seconds });
      now += 1000;
    }
    now += 500;
    assert.equal((await rest()).status, 409);
    assert.equal(limited.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 12);
  });

  it('leaves the deposit untouched on unconfigured or failed trade checks and only bills a successful retry', async t => {
    for (const configured of [false, true]) {
      let requests = 0;
      const rt = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:', supplierAudit: {
          ...loadConfig().supplierAudit, monidGatewayPath: '', monidApiKey: '', tradeApiUrl: '',
        } },
        ...(configured ? { tradeSignalFetcher: async (name: string, year: number) => {
          if (++requests <= 2) throw new Error('private-marker ' + name);
          return { year, us_import_lines: 76, company_candidates: 62, name_match_in_sample: false };
        } } : {}),
      });
      t.after(() => rt.close());
      const account = rt.creditLedger.createAccount({ label: 'trade-check', initialCredits: 48 });
      const api = createHttpApp(rt);
      const payload = { ...seller, include_trade_signals: true };
      const headers = { Authorization: 'Bearer ' + account.rawKey, 'Idempotency-Key': 'trade-opt-in',
        'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
      const rest = () => api.request(SUPPLIER_AUDIT_SEO_METADATA.routePath, {
        method: 'POST', headers, body: JSON.stringify(payload),
      });
      const failed = await rest();
      assert.equal(failed.status, 503);
      assert.equal(failed.headers.get('x-credits-charged'), null);
      const error = await failed.json() as { error: string; message: string; charged: boolean };
      assert.equal(error.error, 'UPSTREAM_UNAVAILABLE');
      assert.equal(error.charged, false);
      assert.match(error.message, configured ? /temporarily unavailable/ : /not configured/);
      assert.doesNotMatch(error.message, /private-marker|Sample Retail/);
      const retry = await api.request('/mcp', { method: 'POST', headers, body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: SUPPLIER_AUDIT_SEO_METADATA.mcpName, arguments: payload },
      }) });
      assert.equal(retry.status, 200);
      const { result } = await retry.json() as { result: { isError: boolean; content: Array<{ text: string }> } };
      assert.equal(result.isError, true);
      assert.deepEqual(JSON.parse(result.content[0]!.text), error);
      assert.equal(rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 48);
      if (configured) {
        const ok = await rest();
        assert.equal(ok.status, 200);
        assert.equal(ok.headers.get('x-credits-charged'), '24');
        assert.equal(ok.headers.get('x-upstream-cost-usd'), '0.000000');
        assert.equal((await rest()).status, 409);
        assert.equal(rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 24);
        assert.equal(requests, 3);
      }
    }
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
      ...tools.map(([tool]) => [tool, { ...tool.inputExample, typo_in_material: true }, 400] as const),
      [PACKAGING_CLIFF_SEO_METADATA, { ...parcel, min_inner_mm: { length: 100, width: 20, height: 20, depth: 40 } }, 400],
      [PACKAGING_CLIFF_SEO_METADATA, { ...parcel, merchant_quotes: [{ ...quote, current_fee_usd: 19.999 }] }, 400],
      [PACKAGING_CLIFF_SEO_METADATA, { ...parcel, merchant_quotes: [{ ...quote, target_outer_mm: { ...quote.target_outer_mm, height: 90.32 } }] }, 400],
      [SUPPLIER_AUDIT_SEO_METADATA, { ...seller, owners: [{ name: 'Sample Holding', share_pct: 19.999 }] }, 400],
      [PACKAGING_CLIFF_SEO_METADATA, { ...PACKAGING_CLIFF_SEO_METADATA.inputExample, unit_weight_lb: 1 }, 400],
      [PACKAGING_CLIFF_SEO_METADATA, { ...PACKAGING_CLIFF_SEO_METADATA.inputExample, ground_zone: 9 }, 400],
      [COMPLIANCE_GUARD_SEO_METADATA, badListing, 400],
      [CERT_LAB_VERIFY_SEO_METADATA, badRecord, 400],
      [CERT_LAB_VERIFY_SEO_METADATA, { ...deviceComparison, fda_510k_number: 'P000001' }, 400],
      [CERT_LAB_VERIFY_SEO_METADATA, { ...deviceComparison, fda_510k_number: undefined, ul_standard: 'UL 1642' }, 400],
      [COMPLIANCE_GUARD_SEO_METADATA, { product_description: 'Rechargeable car toy', include_cpsc_recalls: true }, 503],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', include_trade_signals: true }, 503],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', verify_registration: true }, 400],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', uscc: '91441900MA51ABCD10', verify_registration: true }, 503],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', owners: [{ name: 'ACME', share_pct: 51 }, { name: 'Beta', share_pct: 50 }] }, 400],
      [SUPPLIER_AUDIT_SEO_METADATA, { supplier_name: 'Sample Retail Ltd.', owners: [{ name: 'ACME Ltd', share_pct: 51 }, { name: 'Acme Ltd.', share_pct: 20 }] }, 400],
      [CERT_LAB_VERIFY_SEO_METADATA, { product_type: 'Catheter', fda_510k_number: 'K193632', fda_lot: 'LOT99' }, 400],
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
