import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
import { createAppRuntime } from '../src/core/runtime.js';
import {
  ApifyInputError,
  executeStudioToolByName,
  isApifyStandardRunMode,
  runApifyStandardTask,
} from '../src/shells/apify-entry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../src/tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../src/tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../src/tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../src/tools/cn-us-landed-cost/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../src/tools/entity-domain-consistency/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../src/tools/max-fob-reverse-calc/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../src/tools/oss-package-health-audit/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../src/tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../src/tools/promo-price-compliance/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../src/tools/shopify-catalog-diff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../src/tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../src/tools/us-job-posting-compliance/schema.js';

process.env.LOG_SILENT = '1';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

interface CapturedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

function createMockApifyFetch(options: {
  inputRecord: unknown;
  datasetStatus?: number;
  ppeStatus?: number;
}) {
  const calls: CapturedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    }
    const body =
      typeof init?.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, headers, body });

    if (method === 'GET' && url.includes('/records/INPUT')) {
      return new Response(JSON.stringify(options.inputRecord), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (method === 'POST' && url.includes('/datasets/') && url.endsWith('/items')) {
      const status = options.datasetStatus ?? 201;
      return new Response(status < 300 ? '{}' : 'dataset failure', { status });
    }
    if (method === 'POST' && url.includes('/actor-runs/') && url.endsWith('/charge')) {
      const status = options.ppeStatus ?? 200;
      return new Response(status < 300 ? '{}' : 'charge failure', { status });
    }
    if (method === 'PUT' && url.includes('/records/OUTPUT')) {
      return new Response('{}', { status: 201 });
    }
    return new Response('not found', { status: 404 });
  };
  return { fetchImpl, calls };
}

describe('Apify Standard Dataset Run mode, Public Tasks & Store Compliance', () => {
  const runtime = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:' },
    recallFetcher: async () => null,
    precisionRecallFetcher: async () => null,
    externalTradeFetcher: async () => null,
  });

  after(() => runtime.close());

  it('detects Apify Standard Run vs Standby vs standalone mode accurately', () => {
    assert.equal(
      isApifyStandardRunMode({
        APIFY_IS_AT_HOME: '1',
        APIFY_META_ORIGIN: 'WEB',
        ACTOR_STANDBY_PORT: '4321',
        ACTOR_DEFAULT_DATASET_ID: 'ds-123',
        ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-123',
      }),
      true,
    );
    assert.equal(
      isApifyStandardRunMode({
        APIFY_IS_AT_HOME: '1',
        APIFY_META_ORIGIN: 'STANDBY',
        ACTOR_STANDBY_PORT: '4321',
        ACTOR_DEFAULT_DATASET_ID: 'ds-123',
        ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-123',
      }),
      false,
    );
    assert.equal(
      isApifyStandardRunMode({
        APIFY_IS_AT_HOME: '1',
        ACTOR_STANDBY_PORT: '8787',
        ACTOR_DEFAULT_DATASET_ID: 'ds-123',
        ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-123',
      }),
      false,
    );
    assert.equal(isApifyStandardRunMode({ PORT: '8787' }), false);
  });

  it('executes all 12 tools via executeStudioToolByName with exact credit & USD pricing', async () => {
    const cases: Array<{ mcpName: string; payload: Record<string, unknown>; credits: number }> = [
      {
        mcpName: TOOL_SEO_METADATA.mcpName,
        payload: { ...TOOL_SEO_METADATA.inputExample, include_cpsc_recalls: false },
        credits: 12,
      },
      {
        mcpName: PACKAGING_CLIFF_SEO_METADATA.mcpName,
        payload: { ...PACKAGING_CLIFF_SEO_METADATA.inputExample },
        credits: 12,
      },
      {
        mcpName: COMPLIANCE_GUARD_SEO_METADATA.mcpName,
        payload: { ...COMPLIANCE_GUARD_SEO_METADATA.inputExample, include_cpsc_recalls: false },
        credits: 12,
      },
      {
        mcpName: SUPPLIER_AUDIT_SEO_METADATA.mcpName,
        payload: { ...SUPPLIER_AUDIT_SEO_METADATA.inputExample, include_trade_signals: false },
        credits: 24,
      },
      {
        mcpName: CERT_LAB_VERIFY_SEO_METADATA.mcpName,
        payload: { ...CERT_LAB_VERIFY_SEO_METADATA.inputExample, include_live_fda: false },
        credits: 24,
      },
      {
        mcpName: US_JOB_POSTING_SEO_METADATA.mcpName,
        payload: { ...US_JOB_POSTING_SEO_METADATA.inputExample },
        credits: 12,
      },
      {
        mcpName: PROMO_PRICE_SEO_METADATA.mcpName,
        payload: { ...PROMO_PRICE_SEO_METADATA.inputExample },
        credits: 12,
      },
      {
        mcpName: APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName,
        payload: { ...APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample },
        credits: 12,
      },
      {
        mcpName: MAX_FOB_REVERSE_SEO_METADATA.mcpName,
        payload: { ...MAX_FOB_REVERSE_SEO_METADATA.inputExample },
        credits: 3,
      },
      {
        mcpName: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.mcpName,
        payload: { ...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample, run_live_checks: false },
        credits: 8,
      },
      {
        mcpName: OSS_PACKAGE_HEALTH_SEO_METADATA.mcpName,
        payload: { ...OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample, live_lookup: false },
        credits: 4,
      },
      {
        mcpName: SHOPIFY_CATALOG_DIFF_SEO_METADATA.mcpName,
        payload: { ...SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample },
        credits: 5,
      },
    ];

    for (const c of cases) {
      const result = await executeStudioToolByName(runtime, c.mcpName, c.payload);
      assert.equal(result.tool, c.mcpName);
      assert.equal(result.creditsPerCall, c.credits);
      assert.equal(result.priceUsd, Number((c.credits * CREDIT_UNIT_USD).toFixed(2)));
      assert.ok(result.verdict.length > 0, `expected non-empty verdict for ${c.mcpName}`);
      assert.ok(result.output && typeof result.output === 'object');
    }
  });

  it('runs Standard Dataset Run end-to-end with exact PPE charge counts across price tiers', async () => {
    const tierCases = [
      {
        tool: 'calculate_max_fob_reverse',
        payload: MAX_FOB_REVERSE_SEO_METADATA.inputExample,
        expectedCredits: 3,
        expectedPrice: 0.03,
      },
      {
        tool: 'audit_oss_package_health',
        payload: { ...OSS_PACKAGE_HEALTH_SEO_METADATA.inputExample, live_lookup: false },
        expectedCredits: 4,
        expectedPrice: 0.04,
      },
      {
        tool: 'diff_shopify_catalog',
        payload: SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample,
        expectedCredits: 5,
        expectedPrice: 0.05,
      },
      {
        tool: 'check_entity_domain_consistency',
        payload: { ...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample, run_live_checks: false },
        expectedCredits: 8,
        expectedPrice: 0.08,
      },
      {
        tool: 'calculate_cn_us_landed_cost',
        payload: { ...TOOL_SEO_METADATA.inputExample, include_cpsc_recalls: false },
        expectedCredits: 12,
        expectedPrice: 0.12,
      },
      {
        tool: 'audit_china_supplier',
        payload: { ...SUPPLIER_AUDIT_SEO_METADATA.inputExample, include_trade_signals: false },
        expectedCredits: 24,
        expectedPrice: 0.24,
      },
    ];

    for (const tc of tierCases) {
      const { fetchImpl, calls } = createMockApifyFetch({
        inputRecord: { tool: tc.tool, payload: tc.payload },
      });

      const item = await runApifyStandardTask({
        runtime,
        fetchImpl,
        env: {
          APIFY_IS_AT_HOME: '1',
          APIFY_TOKEN: 'apify_api_test_token',
          APIFY_ACTOR_RUN_ID: `run-${tc.tool}`,
          ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-test-1',
          ACTOR_DEFAULT_DATASET_ID: 'ds-test-1',
          APIFY_API_BASE_URL: 'https://api.apify.test',
        },
      });

      assert.equal(item.tool, tc.tool);
      assert.equal(item.credits_charged, tc.expectedCredits);
      assert.equal(item.price_usd, tc.expectedPrice);

      // Strict order: 1) GET INPUT, 2) POST Dataset items, 3) POST PPE charge, 4) PUT OUTPUT
      assert.equal(calls.length, 4);
      assert.equal(calls[0]!.method, 'GET');
      assert.ok(calls[0]!.url.endsWith('/v2/key-value-stores/kvs-test-1/records/INPUT'));
      assert.equal(calls[1]!.method, 'POST');
      assert.ok(calls[1]!.url.endsWith('/v2/datasets/ds-test-1/items'));
      assert.ok(Array.isArray(calls[1]!.body) && (calls[1]!.body as unknown[]).length === 1);
      assert.equal(calls[2]!.method, 'POST');
      assert.ok(calls[2]!.url.endsWith(`/v2/actor-runs/run-${tc.tool}/charge`));
      assert.deepEqual(calls[2]!.body, {
        eventName: APIFY_PPE_EVENT_NAME,
        count: tc.expectedCredits,
      });
      assert.equal(calls[3]!.method, 'PUT');
      assert.ok(calls[3]!.url.endsWith('/v2/key-value-stores/kvs-test-1/records/OUTPUT'));
    }
  });

  it('prices the Apify web form with untouched checkboxes and keeps Chapter 49 choices', async () => {
    const schema = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, '.actor/input_schema.json'), 'utf8'));
    const form = Object.fromEntries(Object.entries(schema.properties as Record<string, {
      prefill?: unknown; default?: unknown; editor?: string;
    }>).flatMap(([key, field]) => {
      const value = field.prefill ?? field.default ?? (field.editor === 'checkbox' ? false : undefined);
      return value === undefined ? [] : [[key, value]];
    }));
    const quote = { ...form, other_costs_usd: 150,
      freight_quotes_usd: { express_air: 750.07, air_freight: 640.29, ocean_lcl: 639.50 } };
    const env = {
      APIFY_META_ORIGIN: 'WEB', APIFY_TOKEN: 'test', APIFY_ACTOR_RUN_ID: 'web-form',
      ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'inputs', ACTOR_DEFAULT_DATASET_ID: 'outputs',
      APIFY_API_BASE_URL: 'https://api.apify.test',
    };
    const priced = async (inputRecord: unknown, origin = 'WEB') => {
      const { fetchImpl, calls } = createMockApifyFetch({ inputRecord });
      const item = await runApifyStandardTask({ runtime, env: { ...env, APIFY_META_ORIGIN: origin }, fetchImpl });
      assert.equal(item.tool, TOOL_SEO_METADATA.mcpName);
      assert.equal(item.credits_charged, 12);
      assert.deepEqual(calls.map(c => c.method), ['GET', 'POST', 'POST', 'PUT']);
      assert.deepEqual(calls.filter(c => c.url.endsWith('/charge')).map(c => c.body),
        [{ eventName: APIFY_PPE_EVENT_NAME, count: 12 }]);
      return item.output as { duty_stack: { exemption_heading?: string };
        shipping_comparison?: { lowest_mode: string; landed_usd: { air_freight: number } };
        landed_cost_summary: { total_landed_cost_usd: number } };
    };
    for (const origin of ['WEB', 'DEVELOPMENT']) {
      assert.equal((await priced(form, origin)).landed_cost_summary.total_landed_cost_usd, 1918.33);
      const routes = (await priced(quote, origin)).shipping_comparison!;
      assert.equal(routes.lowest_mode, 'air_freight');
      assert.equal(routes.landed_usd.air_freight, 2174.87);
    }
    const books = { ...form, hts_code: '4901.99.0093' };
    assert.notEqual((await priced(books)).duty_stack.exemption_heading, '9903.05.92');
    assert.equal((await priced({ ...books, informational_material: true })).duty_stack.exemption_heading, '9903.05.92');

    const { tool, ...fields } = form;
    for (const [origin, inputRecord, code] of [
      ['WEB', { ...form, informational_material: true }, 'INFORMATIONAL_SCOPE_REQUIRED'],
      ['WEB', { tool, payload: fields }, 'INFORMATIONAL_SCOPE_REQUIRED'],
      ['DEVELOPMENT', { tool, payload: fields }, 'INFORMATIONAL_SCOPE_REQUIRED'],
      ['API', form, 'INFORMATIONAL_SCOPE_REQUIRED'],
      ['API', quote, 'VALIDATION_ERROR'],
      ['WEB', { ...quote, freight_usd: 400 }, 'VALIDATION_ERROR'],
      ['WEB', { ...form, quantity: undefined }, 'VALIDATION_ERROR'],
    ] as const) {
      const { fetchImpl, calls } = createMockApifyFetch({ inputRecord });
      await assert.rejects(runApifyStandardTask({ runtime, env: { ...env, APIFY_META_ORIGIN: origin }, fetchImpl }), { code });
      assert.deepEqual(calls.map(c => c.method), ['GET']);
    }
  });

  it('classifies descriptions in the Apify web form and keeps inferred Chapter 49 choices', async () => {
    const form = {
      product_description: 'Trading card game decks', informational_material: false, compare_shipping: false,
      unit_fob_usd: 2.40, quantity: 500, freight_usd: 640, include_cpsc_recalls: false,
    };
    const submit = async (inputRecord: unknown, origin: string, failure?: string) => {
      const { calls, fetchImpl } = createMockApifyFetch({ inputRecord });
      const env = {
        APIFY_META_ORIGIN: origin, APIFY_TOKEN: 'test', APIFY_ACTOR_RUN_ID: 'descriptions',
        ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'inputs', ACTOR_DEFAULT_DATASET_ID: 'outputs',
        APIFY_API_BASE_URL: 'https://api.apify.test',
      };
      const pending = runApifyStandardTask({ runtime, env, fetchImpl });
      if (failure) {
        await assert.rejects(pending, { code: failure });
        assert.deepEqual(calls.map(c => c.method), ['GET']);
        return;
      }
      const item = await pending;
      assert.equal(item.credits_charged, 12);
      assert.deepEqual(calls.map(c => c.method), ['GET', 'POST', 'POST', 'PUT']);
      return item.output as {
        meta: { quote_status: string; warnings: string[] };
        classification: { hts_code: string };
        duty_stack: { exemption_heading?: string };
        landed_cost_summary: { total_landed_cost_usd: number };
      };
    };
    for (const origin of ['WEB', 'DEVELOPMENT']) {
      for (const input of [form, { ...form, hts_code: '  ', product_description: '游戏卡牌' }]) {
        const card = await submit(input, origin);
        assert.equal(card?.classification.hts_code, '9504.40.00.00');
        assert.equal(card.meta.quote_status, 'review');
        assert.ok(card.meta.warnings.includes('CONFIRM_CLASSIFICATION'));
        assert.equal(card.landed_cost_summary.total_landed_cost_usd, 2024.58);
      }
      const book = { ...form, product_description: '漫画书籍' };
      const denied = await submit(book, origin);
      assert.ok(denied);
      assert.ok(denied.classification.hts_code.startsWith('49'));
      assert.notEqual(denied.duty_stack.exemption_heading, '9903.05.92');
      assert.equal((await submit({ ...book, informational_material: true }, origin))?.duty_stack.exemption_heading, '9903.05.92');
      const known = await submit({ ...form, hts_code: '9504400000', product_description: '' }, origin);
      assert.equal(known?.classification.hts_code, '9504.40.00.00');
      await submit({ ...form, hts_code: '9504.' }, origin, 'VALIDATION_ERROR');
      await submit({ ...form, product_description: ' ' }, origin, 'VALIDATION_ERROR');
      await submit({ ...form, informational_material: true }, origin, 'INFORMATIONAL_SCOPE_REQUIRED');
      await submit({ payload: form }, origin, 'INFORMATIONAL_SCOPE_REQUIRED');
    }
    await submit(form, 'API', 'INFORMATIONAL_SCOPE_REQUIRED');
    await submit({ ...form, hts_code: '' }, 'API', 'VALIDATION_ERROR');
  });

  it('supports legacy flat INPUT object defaulting to calculate_cn_us_landed_cost', async () => {
    const { fetchImpl, calls } = createMockApifyFetch({
      inputRecord: {
        hts_code: '9503.00.0073',
        origin_country: 'CN',
        unit_fob_usd: 2.4,
        quantity: 500,
        shipping_mode: 'express_air',
        include_cpsc_recalls: false,
      },
    });

    const item = await runApifyStandardTask({
      runtime,
      fetchImpl,
      env: {
        APIFY_IS_AT_HOME: '1',
        APIFY_TOKEN: 'apify_api_test_token',
        APIFY_ACTOR_RUN_ID: 'run-legacy-flat',
        ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-legacy',
        ACTOR_DEFAULT_DATASET_ID: 'ds-legacy',
        APIFY_API_BASE_URL: 'https://api.apify.test',
      },
    });

    assert.equal(item.tool, 'calculate_cn_us_landed_cost');
    assert.equal(item.credits_charged, 12);
    assert.equal(calls.length, 4);
  });

  it('emits ZERO dataset items and ZERO PPE charges on invalid payload, unknown tool, or dataset error', async () => {
    // 1. Unknown tool
    const unknownMock = createMockApifyFetch({
      inputRecord: { tool: 'nonexistent_tool', payload: {} },
    });
    await assert.rejects(
      () =>
        runApifyStandardTask({
          runtime,
          fetchImpl: unknownMock.fetchImpl,
          env: {
            APIFY_TOKEN: 'tok',
            APIFY_ACTOR_RUN_ID: 'run-bad-1',
            ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-1',
            ACTOR_DEFAULT_DATASET_ID: 'ds-1',
            APIFY_API_BASE_URL: 'https://api.apify.test',
          },
        }),
      (err: unknown) => err instanceof ApifyInputError && err.code === 'UNKNOWN_TOOL',
    );
    assert.equal(unknownMock.calls.length, 1); // Only GET INPUT

    // 2. Invalid Zod payload
    const invalidMock = createMockApifyFetch({
      inputRecord: { tool: 'calculate_max_fob_reverse', payload: { retail_price_usd: -5 } },
    });
    await assert.rejects(
      () =>
        runApifyStandardTask({
          runtime,
          fetchImpl: invalidMock.fetchImpl,
          env: {
            APIFY_TOKEN: 'tok',
            APIFY_ACTOR_RUN_ID: 'run-bad-2',
            ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-1',
            ACTOR_DEFAULT_DATASET_ID: 'ds-1',
            APIFY_API_BASE_URL: 'https://api.apify.test',
          },
        }),
      (err: unknown) => err instanceof ApifyInputError && err.code === 'VALIDATION_ERROR',
    );
    assert.equal(invalidMock.calls.length, 1); // Only GET INPUT

    // 3. Dataset push fails -> zero PPE charge!
    const dsFailMock = createMockApifyFetch({
      inputRecord: {
        tool: 'calculate_max_fob_reverse',
        payload: MAX_FOB_REVERSE_SEO_METADATA.inputExample,
      },
      datasetStatus: 500,
    });
    await assert.rejects(() =>
      runApifyStandardTask({
        runtime,
        fetchImpl: dsFailMock.fetchImpl,
        env: {
          APIFY_TOKEN: 'tok',
          APIFY_ACTOR_RUN_ID: 'run-bad-3',
          ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-1',
          ACTOR_DEFAULT_DATASET_ID: 'ds-1',
          APIFY_API_BASE_URL: 'https://api.apify.test',
        },
      }),
    );
    assert.equal(dsFailMock.calls.length, 2); // GET INPUT + failed POST Dataset; NO charge call!
    assert.ok(!dsFailMock.calls.some((c) => c.url.includes('/charge')));
  });

  it('enforces UNITCOSTLAB_ENABLED_TOOLS filtering for vertical thin-shell Actors', async () => {
    const enabled = new Set(['audit_oss_package_health', 'check_app_sdk_privacy_diff']);

    await assert.rejects(
      () =>
        executeStudioToolByName(
          runtime,
          'calculate_max_fob_reverse',
          MAX_FOB_REVERSE_SEO_METADATA.inputExample,
          { enabledTools: enabled },
        ),
      (err: unknown) => err instanceof ApifyInputError && err.code === 'TOOL_DISABLED',
    );

    const prevEnv = process.env.UNITCOSTLAB_ENABLED_TOOLS;
    process.env.UNITCOSTLAB_ENABLED_TOOLS = 'audit_oss_package_health,check_app_sdk_privacy_diff';
    try {
      const app = createHttpApp(runtime, { apifyChargeFn: async () => {} });
      const res = await app.request('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { result: { tools: Array<{ name: string }> } };
      assert.deepEqual(
        body.result.tools.map((t) => t.name).sort(),
        ['audit_oss_package_health', 'check_app_sdk_privacy_diff'],
      );
    } finally {
      if (prevEnv === undefined) {
        delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
      } else {
        process.env.UNITCOSTLAB_ENABLED_TOOLS = prevEnv;
      }
    }
  });

  it('enforces Apify Store compliance: dedicated .actor/README.md and zero off-platform billing terms', () => {
    const actorJsonPath = path.join(ROOT_DIR, '.actor/actor.json');
    const actorReadmePath = path.join(ROOT_DIR, '.actor/README.md');
    const actorJson = JSON.parse(fs.readFileSync(actorJsonPath, 'utf8')) as {
      version: string;
      readme: string;
      storages?: { dataset?: string };
    };

    assert.equal(actorJson.version, '1.4');
    assert.equal(actorJson.readme, './README.md');
    assert.equal(actorJson.storages?.dataset, './dataset_schema.json');
    assert.ok(fs.existsSync(actorReadmePath), '.actor/README.md must exist');

    const forbiddenPattern = /\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_/i;
    const dirsToScan = [path.join(ROOT_DIR, '.actor'), path.join(ROOT_DIR, 'ops/apify-matrix')];

    const collectFiles = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...collectFiles(full));
        else out.push(full);
      }
      return out;
    };

    const scanned = dirsToScan.flatMap(collectFiles);
    assert.ok(scanned.length >= 6, 'expected Apify metadata and matrix manifests to exist');
    for (const file of scanned) {
      const text = fs.readFileSync(file, 'utf8');
      assert.equal(
        forbiddenPattern.test(text),
        false,
        `Forbidden off-platform payment term found in ${path.relative(ROOT_DIR, file)}`,
      );
    }
  });
});
