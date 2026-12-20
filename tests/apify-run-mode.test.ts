import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { APIFY_PPE_EVENT_NAME, CREDIT_UNIT_USD } from '../src/core/credits.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import {
  ApifyInputError,
  createApifyPpeCharger,
  executeStudioToolByName,
  isApifyStandardRunMode,
  runApifyStandardTask,
} from '../src/shells/apify-entry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { AD_LANDING_DRIFT_SEO_METADATA } from '../src/tools/ad-landing-drift/schema.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../src/tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../src/tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../src/tools/china-supplier-audit/schema.js';
import { CITATION_FRESHNESS_SEO_METADATA } from '../src/tools/citation-freshness-check/schema.js';
import { TOOL_SEO_METADATA } from '../src/tools/cn-us-landed-cost/schema.js';
import { CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA } from '../src/tools/cross-platform-topic-echo/schema.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../src/tools/entity-domain-consistency/schema.js';
import { JOB_BOARD_VERIFY_SEO_METADATA } from '../src/tools/job-board-verify/schema.js';
import { LOCAL_HOURS_HOLIDAY_SEO_METADATA } from '../src/tools/local-hours-holiday-check/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../src/tools/max-fob-reverse-calc/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../src/tools/oss-package-health-audit/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../src/tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../src/tools/promo-price-compliance/schema.js';
import { SAAS_PRICING_DIFF_SEO_METADATA } from '../src/tools/saas-pricing-diff/schema.js';
import { SERP_INTENT_OVERLAP_SEO_METADATA } from '../src/tools/serp-intent-overlap/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../src/tools/shopify-catalog-diff/schema.js';
import { UNIT_PRICE_NORMALIZE_SEO_METADATA } from '../src/tools/unit-price-normalize/schema.js';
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
  ppeStatus?: number | 'timeout';
  billedUnits?: number;
  runStatus?: number;
  runLimit?: number;
  outputUnavailable?: boolean;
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
    if (method === 'GET' && url.includes('/actor-runs/')) {
      return Response.json({ data: {
        chargedEventCounts: { [APIFY_PPE_EVENT_NAME]: options.billedUnits ?? 0 },
        options: { maxTotalChargeUsd: options.runLimit },
      } }, { status: options.runStatus ?? 200 });
    }
    if (method === 'POST' && url.includes('/actor-runs/') && url.endsWith('/charge')) {
      const status = options.ppeStatus ?? 200;
      if (status === 'timeout') throw new Error('mock lost response');
      return new Response(status < 300 ? '{}' : 'charge failure', { status });
    }
    if (method === 'PUT' && url.includes('/records/OUTPUT')) {
      if (options.outputUnavailable) throw new Error('KVS output unavailable');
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

  it('executes all 38 tools via executeStudioToolByName with exact credit & USD pricing', async (t) => {
    t.mock.method(Date, 'now', () => Date.parse(runtime.sanctionsStore.syncedAt));
    const prices = [8, 6, 5, 4, 8, 5, 5, 5, 4, 4, 4, 5, 8, 6, 6, 5, 5, 4];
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
        payload: { ...CERT_LAB_VERIFY_SEO_METADATA.inputExample, include_live_fda_lookup: false },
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
      {
        mcpName: SAAS_PRICING_DIFF_SEO_METADATA.mcpName,
        payload: { ...SAAS_PRICING_DIFF_SEO_METADATA.inputExample },
        credits: 5,
      },
      {
        mcpName: JOB_BOARD_VERIFY_SEO_METADATA.mcpName,
        payload: { ...JOB_BOARD_VERIFY_SEO_METADATA.inputExample },
        credits: 6,
      },
      {
        mcpName: AD_LANDING_DRIFT_SEO_METADATA.mcpName,
        payload: { ...AD_LANDING_DRIFT_SEO_METADATA.inputExample },
        credits: 6,
      },
      {
        mcpName: UNIT_PRICE_NORMALIZE_SEO_METADATA.mcpName,
        payload: { ...UNIT_PRICE_NORMALIZE_SEO_METADATA.inputExample },
        credits: 3,
      },
      {
        mcpName: CITATION_FRESHNESS_SEO_METADATA.mcpName,
        payload: { ...CITATION_FRESHNESS_SEO_METADATA.inputExample },
        credits: 5,
      },
      {
        mcpName: LOCAL_HOURS_HOLIDAY_SEO_METADATA.mcpName,
        payload: { ...LOCAL_HOURS_HOLIDAY_SEO_METADATA.inputExample },
        credits: 3,
      },
      {
        mcpName: SERP_INTENT_OVERLAP_SEO_METADATA.mcpName,
        payload: { ...SERP_INTENT_OVERLAP_SEO_METADATA.inputExample },
        credits: 4,
      },
      {
        mcpName: CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.mcpName,
        payload: { ...CROSS_PLATFORM_TOPIC_ECHO_SEO_METADATA.inputExample },
        credits: 4,
      },
      ...products.map(({ catalog }) => ({
        mcpName: catalog.mcpName,
        payload: catalog.inputExample,
        credits: prices[catalog.index - 21]!,
      })),
    ];

    assert.equal(cases.length, 38);
    for (const c of cases) {
      const result = await executeStudioToolByName(runtime, c.mcpName, c.payload);
      assert.equal(result.tool, c.mcpName);
      assert.equal(result.creditsPerCall, c.credits);
      assert.equal(result.priceUsd, Number((c.credits * CREDIT_UNIT_USD).toFixed(2)));
      assert.ok(result.verdict.length > 0, `expected non-empty verdict for ${c.mcpName}`);
      assert.ok(result.output && typeof result.output === 'object');
    }
  });

  it('rejects the misspelled FDA switch instead of ignoring a request to stay offline', async () => {
    await assert.rejects(
      () => executeStudioToolByName(runtime, CERT_LAB_VERIFY_SEO_METADATA.mcpName, {
        product_type: 'Medical device', fda_510k_number: 'K193632', include_live_fda: false,
      }),
      (err: unknown) => err instanceof ApifyInputError && err.code === 'VALIDATION_ERROR' && err.message.includes('include_live_fda'),
    );
  });

  it('runs Standard Dataset Run end-to-end with exact PPE charge counts across price tiers', async (t) => {
    t.mock.method(Date, 'now', () => Date.parse(runtime.sanctionsStore.syncedAt));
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
      ...products.map(({ catalog }) => ({
        tool: catalog.mcpName,
        payload: catalog.inputExample,
        expectedCredits: catalog.creditsPerCall,
        expectedPrice: catalog.priceUsd,
      })),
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
      assert.equal(calls[2]!.headers['idempotency-key'], `apify-std-run-${tc.tool}-${tc.tool}`);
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

  it('leaves validation and stale screening failures unbilled and records a paid Dataset even if OUTPUT fails', async t => {
    const { catalog } = products.find(p => p.catalog.index === 25)!;
    const env = {
      APIFY_TOKEN: 'test-token', APIFY_ACTOR_RUN_ID: 'screening', APIFY_API_BASE_URL: 'https://api.apify.test',
      ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs-1', ACTOR_DEFAULT_DATASET_ID: 'ds-1',
    };
    const synced = Date.parse(runtime.sanctionsStore.syncedAt);
    let now = synced + 8 * 86_400_000;
    t.mock.method(Date, 'now', () => now);
    const chargedBefore = runtime.metrics.chargedByChannel.apify ?? 0;
    const failedBefore = runtime.metrics.serverErrors5xx;
    for (const [payload, code] of [
      [{}, 'VALIDATION_ERROR'], [catalog.inputExample, 'UPSTREAM_UNAVAILABLE'],
    ] as const) {
      const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: { tool: catalog.mcpName, payload } });
      await assert.rejects(runApifyStandardTask({ runtime, env, fetchImpl }), { code });
      assert.deepEqual(calls.map(c => c.method), ['GET']);
    }
    assert.equal(runtime.metrics.chargedByChannel.apify ?? 0, chargedBefore);
    assert.equal(runtime.metrics.serverErrors5xx, failedBefore + 1);
    now = synced;
    const { calls, fetchImpl } = createMockApifyFetch({
      inputRecord: { tool: catalog.mcpName, payload: catalog.inputExample }, outputUnavailable: true,
    });
    const item = await runApifyStandardTask({ runtime, env, fetchImpl });
    assert.equal(item.credits_charged, catalog.creditsPerCall);
    assert.equal(calls.filter(c => c.url.endsWith('/charge')).length, 1);
    assert.equal(runtime.metrics.chargedByChannel.apify, chargedBefore + 1);
    assert.equal(runtime.metrics.serverErrors5xx, failedBefore + 1);
  });

  const places = products.find(p => p.catalog.index === 30)!.catalog;
  const actorEnv = {
    APIFY_TOKEN: 'test', APIFY_ACTOR_RUN_ID: 'run-1', APIFY_API_BASE_URL: 'https://api.apify.test',
    ACTOR_DEFAULT_KEY_VALUE_STORE_ID: 'kvs', ACTOR_DEFAULT_DATASET_ID: 'dataset',
  };
  const placesInput = { tool: places.mcpName, payload: places.inputExample };
  const placeCall = (id: string | number) => ({
    id, jsonrpc: '2.0', method: 'tools/call', params: { name: places.mcpName, arguments: places.inputExample },
  });
  function standbyPost(app: ReturnType<typeof createHttpApp>, path: string, data: unknown,
                       actorId?: string, key?: string) {
    return app.request(path, {
      method: 'POST', body: JSON.stringify(data),
      headers: {
        'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
        'X-Request-ID': 'user-trace', ...(actorId && { 'X-Actor-Request-ID': actorId }),
        ...(key && { Authorization: 'Bearer ' + key }),
      },
    });
  }

  it('attributes each Standby charge to its Actor request with a distinct stable key for each MCP call', async () => {
    const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: {}, ppeStatus: 201 });
    const app = createHttpApp(runtime, { apifyChargeFn: createApifyPpeCharger(actorEnv, fetchImpl) });
    const restId = '7Hs2kQw9LxP4mN1vB';
    const batchId = '7Hs2kQw9LxP4mN1vC';
    const res = await standbyPost(app, places.routePath, places.inputExample, restId);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-request-id'), 'user-trace');
    for (const ids of [[1, '1'], ['1', 1]]) {
      const batch = await standbyPost(app, '/mcp', ids.map(placeCall), batchId);
      assert.equal(batch.status, 200);
      const results = await batch.json() as { result: { isError?: boolean } }[];
      assert.equal(results.length, 2);
      assert.ok(results.every(r => !r.result.isError));
    }
    assert.deepEqual(calls.map(c => c.body), [restId, batchId, batchId, batchId, batchId].map(requestId => ({
      eventName: APIFY_PPE_EVENT_NAME, count: places.creditsPerCall, requestId,
    })));
    const keys = calls.map(c => c.headers['idempotency-key']);
    assert.ok(keys.every(k => k && k !== 'user-trace'));
    assert.equal(new Set(keys).size, 3);
    assert.deepEqual(keys.slice(1, 3), keys.slice(3).reverse());
    const ambiguous = await standbyPost(app, '/mcp', [placeCall(1), placeCall(1)], batchId);
    assert.equal(ambiguous.status, 400);
    assert.equal(calls.length, 5);
    for (let i = 0; i < 2; i++) {
      assert.equal((await standbyPost(app, places.routePath, places.inputExample)).status, 200);
    }
    assert.notEqual(calls[5]!.headers['idempotency-key'], calls[6]!.headers['idempotency-key']);
  });

  it('isolates Actor billing from local prepaid keys and fails closed when hosted without PPE', async () => {
    const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: {} });
    const app = createHttpApp(runtime, { apifyChargeFn: createApifyPpeCharger(actorEnv, fetchImpl) });
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'standby', initialCredits: 10 });
    const prev = process.env.APIFY_IS_AT_HOME;
    process.env.APIFY_IS_AT_HOME = '1';
    try {
      const missing = createHttpApp(runtime);
      for (const [path, data] of [[places.routePath, places.inputExample], ['/mcp', placeCall(1)]] as const) {
        assert.equal((await standbyPost(app, path, data, 'actor1', rawKey)).status, 401);
        assert.equal((await standbyPost(missing, path, data, 'actor1')).status, 503);
      }
      assert.equal((await standbyPost(missing, '/mcp', { id: 1, jsonrpc: '2.0', method: 'tools/list' })).status, 200);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 10);
      assert.deepEqual(calls, []);
    } finally {
      if (prev === undefined) delete process.env.APIFY_IS_AT_HOME;
      else process.env.APIFY_IS_AT_HOME = prev;
    }
  });

  it('checks the run budget before executing or publishing a Standard item, respecting prior usage and exact cents', async () => {
    for (const [cap, billedUnits, runStatus, code] of [
      ['0.039', 0, 200, 'APIFY_BUDGET_EXCEEDED'], ['0.08', 5, 200, 'APIFY_BUDGET_EXCEEDED'],
      ['0.08', 0, 503, 'APIFY_BUDGET_UNAVAILABLE'], ['NaN', 0, 200, 'APIFY_BUDGET_UNAVAILABLE'],
      ['0', 0, 200, 'APIFY_BUDGET_EXCEEDED'],
    ] as const) {
      const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: placesInput, billedUnits, runStatus });
      const env = { ...actorEnv, ACTOR_MAX_TOTAL_CHARGE_USD: cap };
      await assert.rejects(runApifyStandardTask({ runtime, env, fetchImpl }), { code });
      assert.ok(calls.every(c => c.method === 'GET'));
      assert.equal(calls.length, cap === '0.08' ? 2 : 1);
    }
    const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: placesInput, billedUnits: 25 });
    const env = { ...actorEnv, ACTOR_MAX_TOTAL_CHARGE_USD: '0.29' };
    const item = await runApifyStandardTask({ runtime, env, fetchImpl });
    assert.equal(item.credits_charged, 4);
    assert.deepEqual(calls.map(c => c.method), ['GET', 'GET', 'POST', 'POST', 'PUT']);
  });

  it('reserves the last available Actor units once across concurrent Standby calls and releases on tool failure', async t => {
    const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: {}, billedUnits: 3, runLimit: 0.07 });
    const env = { ...actorEnv, ACTOR_MAX_TOTAL_CHARGE_USD: '0.12' };
    const app = createHttpApp(runtime, { apifyChargeFn: createApifyPpeCharger(env, fetchImpl) });
    const target = products.find(p => p.catalog.index === 30)!;
    const execute = t.mock.method(target, 'execute');
    execute.mock.mockImplementationOnce(async () => { throw new Error('fixture failure'); });
    assert.equal((await standbyPost(app, places.routePath, places.inputExample, 'a')).status, 503);
    const responses = await Promise.all(Array.from({ length: 6 }, (_, i) =>
      standbyPost(app, '/mcp', placeCall(i), 'mcp-' + i)));
    const replies = await Promise.all(responses.map(async r =>
      (await r.json() as { result: { isError?: boolean; content: { text: string }[] } }).result));
    const rejected = replies.filter(r => r.isError);
    assert.equal(rejected.length, 5);
    assert.ok(rejected.every(r => JSON.parse(r.content[0]!.text).error === 'APIFY_BUDGET_EXCEEDED'));
    assert.equal((await standbyPost(app, places.routePath, places.inputExample, 'b')).status, 402);
    assert.equal(execute.mock.callCount(), 2);
    assert.deepEqual(calls.map(c => c.method), ['GET', 'POST']);
  });

  it('distinguishes a definite PPE refusal from an unknown settlement without retrying or reusing uncertain budget', async () => {
    for (const ppeStatus of [403, 503, 'timeout'] as const) {
      const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: {}, ppeStatus });
      const env = { ...actorEnv, ACTOR_MAX_TOTAL_CHARGE_USD: '0.08' };
      const app = createHttpApp(runtime, { apifyChargeFn: createApifyPpeCharger(env, fetchImpl) });
      const paidBefore = runtime.metrics.chargedByChannel.apify;
      const rest = await standbyPost(app, places.routePath, places.inputExample, 'rest');
      assert.equal(rest.status, 503);
      assert.equal(rest.headers.get('x-billing-channel'), null);
      assert.equal(rest.headers.get('x-upstream-cost-usd'), null);
      const rpc = await standbyPost(app, '/mcp', placeCall(1), 'mcp');
      const { result } = await rpc.json() as { result: { isError?: boolean; content: { text: string }[] } };
      assert.equal(result.isError, true);
      for (const error of [await rest.json(), JSON.parse(result.content[0]!.text)]) {
        assert.equal(error.error, ppeStatus === 403 ? 'APIFY_CHARGE_REJECTED' : 'APIFY_CHARGE_UNCONFIRMED');
        assert.equal(error.charged, ppeStatus === 403 ? false : null);
      }
      assert.deepEqual(calls.map(c => c.method), ['GET', 'POST', 'POST']);
      const next = await standbyPost(app, places.routePath, places.inputExample, 'next');
      assert.equal(next.status, ppeStatus === 403 ? 503 : 402);
      assert.equal(calls.length, ppeStatus === 403 ? 4 : 3);
      assert.equal(runtime.metrics.chargedByChannel.apify, paidBefore);
    }
  });

  it('reports zero for local runs without a charger and rejects missing billing credentials on the platform', async () => {
    const { calls, fetchImpl } = createMockApifyFetch({ inputRecord: placesInput });
    const env = { ...actorEnv, APIFY_TOKEN: '' };
    await assert.rejects(runApifyStandardTask({ runtime, fetchImpl, env: { ...env, APIFY_IS_AT_HOME: '1' } }),
      { code: 'APIFY_BILLING_UNAVAILABLE' });
    assert.equal(calls.length, 0);
    const local = await runApifyStandardTask({ runtime, fetchImpl, env });
    assert.equal(local.credits_charged, 0);
    assert.equal(local.price_usd, places.priceUsd);
    assert.deepEqual(calls.map(c => c.method), ['GET', 'POST', 'PUT']);
    assert.equal((calls[1]!.body as { credits_charged: number }[])[0]!.credits_charged, 0);
    assert.equal((calls[2]!.body as { credits_charged: number }).credits_charged, 0);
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
    process.env.UNITCOSTLAB_ENABLED_TOOLS = 'audit_oss_package_health,check_app_sdk_privacy_diff,place_dedupe_increment';
    try {
      const events: number[] = [];
      const app = createHttpApp(runtime, { apifyChargeFn: async event => { events.push(event.count!); } });
      const res = await app.request('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { result: { tools: Array<{ name: string }> } };
      assert.deepEqual(
        body.result.tools.map((t) => t.name).sort(),
        ['audit_oss_package_health', 'check_app_sdk_privacy_diff', 'place_dedupe_increment'],
      );
      const expected = body.result.tools.map(t => t.name);
      const openApi = await (await app.request('/openapi.json')).json() as {
        paths: Record<string, { post?: { operationId: string } }>;
      };
      assert.deepEqual(Object.values(openApi.paths).flatMap(p => p.post ? [p.post.operationId] : []), expected);
      assert.ok(openApi.paths['/health']);
      const manifest = await (await app.request('/monid-connector.json')).json() as { endpoints: { id: string }[] };
      assert.deepEqual(manifest.endpoints.map(e => e.id), expected);
      const root = await (await app.request('/', { headers: { Accept: 'application/json' } })).json() as {
        endpoints: { mcp_tool: string; billing: string[] }[];
      };
      assert.deepEqual(root.endpoints.map(e => e.mcp_tool), expected);
      assert.ok(root.endpoints.every(e => e.billing.length === 1 && e.billing[0] === 'apify_ppe'));
      const places = products.find(p => p.catalog.index === 30)!.catalog;
      const disabled = products.find(p => p.catalog.index === 21)!.catalog;
      const request = (tool: typeof places) => app.request(tool.routePath, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tool.inputExample),
      });
      assert.equal((await request(disabled)).status, 404);
      assert.equal((await request(places)).status, 200);
      assert.deepEqual(events, [places.creditsPerCall]);
      await assert.rejects(executeStudioToolByName(runtime, disabled.mcpName, disabled.inputExample, {
        enabledTools: new Set([places.mcpName]),
      }), { code: 'TOOL_DISABLED' });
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

    assert.equal(actorJson.version, '1.6');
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
