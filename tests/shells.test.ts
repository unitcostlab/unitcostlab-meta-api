import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { BudgetGuardError } from '../src/core/cost-guard.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { products } from '../src/products/registry.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

const STRIPE_SECRET = 'whsec_studio_phase2_test_secret';

function signStripeBody(rawBody: string, secret = STRIPE_SECRET): string {
  const ts = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`, 'utf8').digest('hex');
  return `t=${ts},v1=${v1}`;
}

describe('Four Delivery Shells Integration (x402, Stripe Credits, Apify MCP/PPE, Monid + Limiter)', () => {
  describe('Shell 1: x402 + Bazaar Discovery + Zero-Charge on 400/503', () => {
    let runtime: AppRuntime;
    let settleCalls = 0;

    const mockFacilitator: FacilitatorClient = {
      async verify() {
        return { isValid: true, payer: '0x1111111111111111111111111111111111111111' };
      },
      async settle() {
        settleCalls += 1;
        return {
          success: true,
          transaction: '0xdeadbeef',
          network: 'eip155:8453',
          payer: '0x1111111111111111111111111111111111111111',
        };
      },
      async getSupported() {
        return {
          kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
          extensions: ['bazaar'],
          signers: { 'eip155:*': ['0x0000000000000000000000000000000000000001'] },
        };
      },
    };

    before(() => {
      runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          publicBaseUrl: 'https://api.unitcostlab.com',
          x402: {
            enabled: true,
            payTo: '0x2222222222222222222222222222222222222222',
            network: 'eip155:8453',
            facilitatorUrl: 'https://facilitator.payai.network',
            facilitatorApiKey: '',
            cdpApiKeyName: '',
            cdpApiKeyPrivateKey: '',
          },
        },
        recallFetcher: async () => ({ count: 2, topHazards: ['Small parts'] }),
      });
    });

    after(() => {
      runtime.close();
    });

    it('GT-06 over HTTP: invalid payload returns 400 BEFORE x402 gate (never returns 402)', async () => {
      const app = createHttpApp(runtime, {
        x402FacilitatorClient: mockFacilitator,
        x402SyncOnStart: true,
      });

      const res = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hts_code: '9503.00.0073',
          origin_country: 'VN',
          unit_fob_usd: 2.4,
          quantity: 100,
        }),
      });

      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, 'VALIDATION_ERROR');
      assert.equal(settleCalls, 0);
    });

    it('Valid unpaid request triggers HTTP 402 with Base USDC payment-required + Bazaar discovery extension', async () => {
      const app = createHttpApp(runtime, {
        x402FacilitatorClient: mockFacilitator,
        x402SyncOnStart: true,
      });

      const res = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
        }),
      });

      assert.equal(res.status, 402);
      const paymentHeader = res.headers.get('payment-required');
      assert.ok(paymentHeader, 'Expected PAYMENT-REQUIRED header on 402 response');
      const decoded = JSON.parse(Buffer.from(paymentHeader, 'base64').toString('utf8')) as {
        resource: { url: string };
        accepts?: Array<{ network?: string; amount?: string; payTo?: string }>;
        extensions?: Record<string, unknown>;
      };
      assert.equal(decoded.resource.url, 'https://api.unitcostlab.com/v1/cn-us-landed-cost');
      assert.equal(decoded.accepts?.[0]?.network, 'eip155:8453');
      assert.equal(decoded.accepts?.[0]?.amount, '120000'); // $0.12 USDC (6 decimals)
      assert.ok(decoded.extensions && 'bazaar' in decoded.extensions, 'Expected Bazaar discovery extension in 402');
      assert.equal(settleCalls, 0);
    });

    it('prices each new synchronous route in Base USDC without executing an unpaid request', async () => {
      const app = createHttpApp(runtime, {
        x402FacilitatorClient: mockFacilitator,
        x402SyncOnStart: true,
      });
      const challenges = runtime.metrics.paymentRequired402;
      for (const { catalog: tool } of products) {
        const res = await app.request(tool.routePath, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tool.inputExample),
        });
        assert.equal(res.status, 402, tool.routePath);
        const header = res.headers.get('payment-required');
        assert.ok(header);
        const offer = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
        assert.equal(offer.resource.url, runtime.config.publicBaseUrl + tool.routePath);
        assert.equal(offer.accepts[0].network, 'eip155:8453');
        assert.equal(offer.accepts[0].amount, String(tool.creditsPerCall * 10_000));
      }
      assert.equal(runtime.metrics.paymentRequired402 - challenges, 18);
      assert.equal(runtime.metrics.chargedByChannel.x402, undefined);
      assert.equal(settleCalls, 0);
    });
  });

  describe('Shell 2: Stripe Prepaid Credit Packs + HMAC Verification + Idempotency + Post-200 Debit', () => {
    let runtime: AppRuntime;
    let failMode = false;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          auth: {
            required: true,
            stripeWebhookSecret: STRIPE_SECRET,
            adminApiToken: 'adm_test_token',
          },
          stripePaymentLinkIds: {
            starter_85: 'plink_starter_test',
            growth_460: 'plink_growth_test',
            scale_2100: 'plink_scale_test',
          },
          rateLimit: {
            windowMs: 60_000,
            maxHits: 100,
            maxBuckets: 200,
          },
        },
        classifier: async () => {
          if (failMode) {
            throw new BudgetGuardError(0.02, 0.015, 'simulated_llm_over_cap');
          }
          return {
            primaryDigits: '9503000073',
            confidence: 0.9,
            alternativeDigits: [],
            mode: 'fts_llm_classified',
            upstreamCostUsd: 0.0002,
          };
        },
        recallFetcher: async () => ({ count: 5, topHazards: ['Choking'] }),
      });
    });

    after(() => {
      runtime.close();
    });

    it('Rejects tampered Stripe webhook signatures via @website/payment HMAC check', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': 't=1700000000,v1=deadbeef',
        },
        body: JSON.stringify({ id: 'evt_bad_1', type: 'checkout.session.completed' }),
      });
      assert.equal(res.status, 400);
      const data = (await res.json()) as { error: string };
      assert.equal(data.error, 'INVALID_STRIPE_SIGNATURE');
    });

    it('Tops up credits idempotently, debits strictly on 200, and guarantees ZERO debit on 400 & 503', async () => {
      const app = createHttpApp(runtime);
      const account = runtime.creditLedger.createAccount({ label: 'test-buyer', initialCredits: 0 });

      // 1. Valid Stripe webhook for $10 starter_85 pack
      const eventBody = JSON.stringify({
        id: 'evt_stripe_topup_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_001',
            payment_status: 'paid',
            amount_total: 1000,
            metadata: {
              pack_id: 'starter_85',
              api_key_hash: account.keyHash,
            },
          },
        },
      });

      const topupRes = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(eventBody),
        },
        body: eventBody,
      });
      assert.equal(topupRes.status, 200);
      const topupData = (await topupRes.json()) as { applied: boolean; credits_remaining: number };
      assert.equal(topupData.applied, true);
      assert.equal(topupData.credits_remaining, 1020);

      // 2. Duplicate replay of same Stripe event ID must NOT double-credit
      const replayRes = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(eventBody),
        },
        body: eventBody,
      });
      assert.equal(replayRes.status, 200);
      const replayData = (await replayRes.json()) as { duplicate: boolean; credits_remaining: number };
      assert.equal(replayData.duplicate, true);
      assert.equal(replayData.credits_remaining, 1020);

      // 3. Valid API call succeeds (200) and debits exactly 12 credits ($0.12) (1020 -> 1008)
      const okRes = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${account.rawKey}`,
        },
        body: JSON.stringify({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
        }),
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get('x-credits-remaining'), '1008');
      assert.equal(okRes.headers.get('x-billing-channel'), 'stripe_credit');
      assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 1008);

      // 4. Invalid request (400) -> ZERO debit (remains 1008)
      const badRes = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${account.rawKey}`,
        },
        body: JSON.stringify({ origin_country: 'VN', unit_fob_usd: 2.4, quantity: 100 }),
      });
      assert.equal(badRes.status, 400);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 1008);

      // 5. Upstream BudgetGuardError (503) -> ZERO debit (remains 1008)
      failMode = true;
      const errRes = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${account.rawKey}`,
        },
        body: JSON.stringify({
          product_description: 'budget trigger plush keychain test sample',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 100,
        }),
      });
      failMode = false;
      assert.equal(errRes.status, 503);
      assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 1008);

      // 6. Zero-credit key gets 402 INSUFFICIENT_CREDITS
      const emptyAcc = runtime.creditLedger.createAccount({ label: 'empty', initialCredits: 0 });
      const noCreditRes = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${emptyAcc.rawKey}`,
        },
        body: JSON.stringify({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 100,
        }),
      });
      assert.equal(noCreditRes.status, 402);
    });

    it('Provisions a new Stripe buyer idempotently, serves /checkout/success + /v1/checkout/claim, checks /v1/account/balance, and expires sealed key after grace window', async () => {
      const app = createHttpApp(runtime);
      const sessionId = 'cs_live_newbuyer_000123456789';
      const newBuyerEvent = JSON.stringify({
        id: 'evt_stripe_new_buyer_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: sessionId,
            payment_status: 'paid',
            amount_total: 4900,
            metadata: {
              pack_id: 'growth_460',
              label: 'first-time-buyer',
            },
          },
        },
      });

      // 1. Before webhook arrives, /v1/checkout/claim returns 202 pending
      const pendingRes = await app.request('/v1/checkout/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      assert.equal(pendingRes.status, 202);

      // 2. First webhook delivery creates account + sealed claim
      const firstHook = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(newBuyerEvent),
        },
        body: newBuyerEvent,
      });
      assert.equal(firstHook.status, 200);
      const firstData = (await firstHook.json()) as {
        provisioned: boolean;
        duplicate: boolean;
        credits_remaining: number;
        order_no: string;
      };
      assert.equal(firstData.provisioned, true);
      assert.equal(firstData.duplicate, false);
      assert.equal(firstData.credits_remaining, 5520);

      // 3. Stripe webhook retry with same session/event is strictly idempotent
      const retryHook = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(newBuyerEvent),
        },
        body: newBuyerEvent,
      });
      assert.equal(retryHook.status, 200);
      const retryData = (await retryHook.json()) as {
        provisioned: boolean;
        duplicate: boolean;
        credits_remaining: number;
        order_no: string;
      };
      assert.equal(retryData.provisioned, false);
      assert.equal(retryData.duplicate, true);
      assert.equal(retryData.credits_remaining, 5520);
      assert.equal(retryData.order_no, firstData.order_no);

      // 4. Claim API reveals usable ama_live_... key
      const claimRes = await app.request('/v1/checkout/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      assert.equal(claimRes.status, 200);
      const claimData = (await claimRes.json()) as {
        status: string;
        api_key: string;
        credits: number;
        pack_id: string;
      };
      assert.equal(claimData.status, 'claimed');
      assert.ok(claimData.api_key.startsWith('ama_live_'));
      assert.equal(claimData.credits, 5520);
      assert.equal(claimData.pack_id, 'growth_460');

      // 5. Claimed key works immediately on /v1/account/balance and /v1/cn-us-landed-cost
      const balBefore = await app.request('/v1/account/balance', {
        method: 'GET',
        headers: { Authorization: `Bearer ${claimData.api_key}` },
      });
      assert.equal(balBefore.status, 200);
      const balJson = (await balBefore.json()) as { credits_remaining: number; total_consumed: number; credit_unit_usd: number };
      assert.equal(balJson.credits_remaining, 5520);
      assert.equal(balJson.total_consumed, 0);
      assert.equal(balJson.credit_unit_usd, 0.01);

      const apiCall = await app.request('/v1/cn-us-landed-cost', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${claimData.api_key}`,
        },
        body: JSON.stringify({
          hts_code: '9503.00.0073',
          origin_country: 'CN',
          unit_fob_usd: 2.4,
          quantity: 500,
        }),
      });
      assert.equal(apiCall.status, 200);
      assert.equal(apiCall.headers.get('x-credits-remaining'), '5508');

      // 6. Refreshing within 15m grace still succeeds, but after 16m the sealed key is wiped
      const afterGrace = runtime.creditLedger.claimStripeSessionKey({
        stripeSessionId: sessionId,
        sealSecret: runtime.config.auth.adminApiToken,
        nowMs: Date.now() + 16 * 60 * 1000,
      });
      assert.equal(afterGrace.status, 'already_claimed');

      const postWipeHttp = await app.request('/v1/checkout/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      assert.equal(postWipeHttp.status, 410);

      // 7. /checkout/success HTML receipt page has strict CSP + no-store
      const pageRes = await app.request(`/checkout/success?session_id=${sessionId}`);
      assert.equal(pageRes.status, 200);
      assert.equal(pageRes.headers.get('cache-control'), 'no-store');
      assert.ok(pageRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
      assert.ok((await pageRes.text()).includes('/v1/checkout/claim'));
    });

    it('Resolves Managed Payments multi-currency checkouts deterministically via session.payment_link with empty metadata', async () => {
      const app = createHttpApp(runtime);
      const eurSessionId = 'cs_live_mp_eur_scale_001';
      const eurEvent = JSON.stringify({
        id: 'evt_stripe_mp_eur_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: eurSessionId,
            payment_status: 'paid',
            payment_link: 'plink_scale_test',
            currency: 'eur',
            amount_total: 18500,
            metadata: {},
          },
        },
      });

      const eurRes = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(eurEvent),
        },
        body: eurEvent,
      });
      assert.equal(eurRes.status, 200);
      const eurData = (await eurRes.json()) as {
        provisioned: boolean;
        credits_remaining: number;
      };
      assert.equal(eurData.provisioned, true);
      assert.equal(eurData.credits_remaining, 25200);

      const claimRes = await app.request('/v1/checkout/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: eurSessionId }),
      });
      assert.equal(claimRes.status, 200);
      const claimData = (await claimRes.json()) as {
        status: string;
        api_key: string;
        credits: number;
        pack_id: string;
      };
      assert.equal(claimData.status, 'claimed');
      assert.equal(claimData.pack_id, 'scale_2100');
      assert.equal(claimData.credits, 25200);
      assert.ok(claimData.api_key.startsWith('ama_live_'));

      // Expanded payment_link object form + GBP Adaptive Pricing
      const gbpSessionId = 'cs_live_mp_gbp_starter_001';
      const gbpEvent = JSON.stringify({
        id: 'evt_stripe_mp_gbp_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: gbpSessionId,
            payment_status: 'paid',
            payment_link: { id: 'plink_starter_test' },
            currency: 'gbp',
            amount_total: 820,
          },
        },
      });

      const gbpRes = await app.request('/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripeBody(gbpEvent),
        },
        body: gbpEvent,
      });
      assert.equal(gbpRes.status, 200);
      const gbpData = (await gbpRes.json()) as {
        provisioned: boolean;
        credits_remaining: number;
      };
      assert.equal(gbpData.provisioned, true);
      assert.equal(gbpData.credits_remaining, 1020);
    });

    it('Allows unauthenticated MCP initialize and tools/list discovery under AUTH_REQUIRED=true while still gating tools/call with 401', async () => {
      const app = createHttpApp(runtime);
      const mcpHeaders = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      };

      const listRes = await app.request('/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as { result?: { tools?: Array<{ name: string }> } };
      assert.equal(listJson.result?.tools?.length, 38);
      assert.deepEqual(
        listJson.result?.tools?.map((t) => t.name),
        [
          'calculate_cn_us_landed_cost',
          'check_packaging_fee_cliff',
          'check_us_product_compliance',
          'audit_china_supplier',
          'verify_product_cert_and_lab',
          'check_us_job_posting_compliance',
          'check_promo_price_compliance',
          'check_app_sdk_privacy_diff',
          'calculate_max_fob_reverse',
          'check_entity_domain_consistency',
          'audit_oss_package_health',
          'diff_shopify_catalog',
          'diff_saas_pricing',
          'verify_job_board_listing',
          'check_ad_landing_drift',
          'normalize_unit_prices',
          'check_citation_freshness',
          'check_local_hours_holiday',
          'analyze_serp_intent_overlap',
          'analyze_cross_platform_topics',
          ...products.map(p => p.catalog.mcpName),
        ],
      );

      const callRes = await app.request('/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'check_packaging_fee_cliff',
            arguments: { length_cm: 46, width_cm: 35, height_cm: 20, unit_weight_kg: 1.5 },
          },
        }),
      });
      assert.equal(callRes.status, 401);
      const callJson = (await callRes.json()) as { error?: string };
      assert.equal(callJson.error, 'AUTH_REQUIRED');
    });

    it('Prevents duplicate client X-Request-Id from crashing credit debit and pre-checks 24-credit balance before MCP tool execution', async () => {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'req-id-and-mcp-guard', initialCredits: 36 });

      // 1. Two valid paid REST calls reusing the exact same client X-Request-Id must BOTH succeed and debit 24 credits total
      for (let i = 0; i < 2; i += 1) {
        const res = await app.request('/v1/cn-us-landed-cost', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${acct.rawKey}`,
            'X-Request-Id': 'dup-client-req-id-001',
          },
          body: JSON.stringify({
            hts_code: '9503.00.0073',
            origin_country: 'CN',
            unit_fob_usd: 2.4,
            quantity: 100,
          }),
        });
        assert.equal(res.status, 200);
      }
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 12);

      // 2. With 12 credits left, calling a 24-credit MCP tool must fail BEFORE execution with INSUFFICIENT_CREDITS and zero debit
      const mcpRes = await app.request('/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${acct.rawKey}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 99,
          method: 'tools/call',
          params: {
            name: 'audit_china_supplier',
            arguments: { supplier_name: 'Dongguan Precision Molding Co., Ltd.' },
          },
        }),
      });
      assert.equal(mcpRes.status, 200);
      const mcpJson = (await mcpRes.json()) as {
        result?: { isError?: boolean; content?: Array<{ text?: string }> };
      };
      assert.equal(mcpJson.result?.isError, true);
      assert.ok(mcpJson.result?.content?.[0]?.text?.includes('INSUFFICIENT_CREDITS'));
      assert.equal(runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining, 12);
    });
  });

  describe('Shell 3 & 4: Apify Standby MCP + PPE, Monid Manifest & Rate Limiter', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          rateLimit: {
            windowMs: 60_000,
            maxHits: 8,
            maxBuckets: 100,
          },
        },
        recallFetcher: async () => ({ count: 4, topHazards: ['Small parts'] }),
      });
    });

    after(() => {
      runtime.close();
    });

    it('Apify readiness probe returns 200 ok with zero charge', async () => {
      let chargeCount = 0;
      const app = createHttpApp(runtime, {
        apifyChargeFn: async () => {
          chargeCount += 1;
        },
      });

      const probe = await app.request('/', {
        method: 'GET',
        headers: { 'x-apify-container-server-readiness-probe': '1' },
      });
      assert.equal(probe.status, 200);
      assert.equal(chargeCount, 0);
    });

    it('Streamable HTTP /mcp lists calculate_cn_us_landed_cost, charges ONLY on valid tool success', async () => {
      const chargedEvents: string[] = [];
      const app = createHttpApp(runtime, {
        apifyChargeFn: async ({ eventName }) => {
          chargedEvents.push(eventName);
        },
      });

      const mcpHeaders = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'x-forwarded-for': '10.0.0.1',
      };

      // tools/list
      const listRes = await app.request('/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as { result?: { tools?: Array<{ name: string; description?: string }> } };
      const tool = listJson.result?.tools?.find((t) => t.name === 'calculate_cn_us_landed_cost');
      assert.ok(tool, 'Expected calculate_cn_us_landed_cost in MCP tools/list');
      assert.ok(tool.description?.includes('9903.05.31'));
      assert.equal(chargedEvents.length, 0);

      // Valid tools/call -> succeeds and fires PPE charge once
      const callRes = await app.request('/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'calculate_cn_us_landed_cost',
            arguments: {
              hts_code: '9503.00.0073',
              origin_country: 'CN',
              unit_fob_usd: 2.4,
              quantity: 500,
            },
          },
        }),
      });
      assert.equal(callRes.status, 200);
      const callJson = (await callRes.json()) as {
        result?: { isError?: boolean; content?: Array<{ text?: string }> };
      };
      assert.notEqual(callJson.result?.isError, true);
      const parsedOut = JSON.parse(callJson.result?.content?.[0]?.text || '{}') as {
        duty_stack?: { effective_total_duty_pct?: number };
      };
      assert.equal(parsedOut.duty_stack?.effective_total_duty_pct, 12.5);
      assert.deepEqual(chargedEvents, ['unitcost-credit']);

      // Invalid tools/call (VN corridor) -> returns isError=true and ZERO additional charge
      const badCallRes = await app.request('/mcp', {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'calculate_cn_us_landed_cost',
            arguments: {
              hts_code: '9503.00.0073',
              origin_country: 'VN',
              unit_fob_usd: 2.4,
              quantity: 100,
            },
          },
        }),
      });
      assert.equal(badCallRes.status, 200);
      const badCallJson = (await badCallRes.json()) as { result?: { isError?: boolean } };
      assert.equal(badCallJson.result?.isError, true);
      assert.equal(chargedEvents.length, 1, 'Invalid MCP call MUST NOT fire Actor.charge()');
    });

    it('Discovery endpoints (/health, /openapi.json, /monid-connector.json) and rate limiter (429)', async () => {
      const app = createHttpApp(runtime);

      const health = await app.request('/health');
      assert.equal(health.status, 200);
      const hJson = (await health.json()) as { status: string; hts_schedule: { record_count: number } };
      assert.equal(hJson.status, 'ok');
      assert.ok(hJson.hts_schedule.record_count >= 20);

      const healthz = await app.request('/healthz');
      assert.equal(healthz.status, 200);
      const healthJson = await healthz.json() as { version: string; tools_live: string[] };
      assert.equal(healthJson.version, '1.6.0');
      assert.equal(healthJson.tools_live.length, 38);

      const root = await app.request('/');
      assert.equal(root.status, 200);
      const rootJson = (await root.json()) as {
        version: string;
        endpoints: Array<{ path: string; title?: string; description?: string; tags?: string[] }>;
      };
      assert.equal(rootJson.version, '1.6.0');
      assert.equal(rootJson.endpoints.length, 38);
      assert.deepEqual(rootJson.endpoints.map(ep => ep.path), healthJson.tools_live);
      assert.equal(rootJson.endpoints[0]?.path, '/v1/cn-us-landed-cost');
      for (const ep of rootJson.endpoints) {
        assert.ok(ep.title && ep.title.length >= 10, `Root discovery ${ep.path} must include title`);
        assert.ok(ep.description && ep.description.length >= 60, `Root discovery ${ep.path} must include rich description`);
        assert.ok(Array.isArray(ep.tags) && ep.tags.length >= 3, `Root discovery ${ep.path} must include tags`);
      }

      const robots = await app.request('/robots.txt');
      assert.equal(robots.status, 200);
      assert.ok((await robots.text()).includes('Allow: /openapi.json'));

      const openapi = await app.request('/openapi.json');
      assert.equal(openapi.status, 200);
      const oaJson = (await openapi.json()) as { openapi: string; paths: Record<string, unknown> };
      assert.equal(oaJson.openapi, '3.1.0');
      assert.ok('/v1/cn-us-landed-cost' in oaJson.paths);
      assert.ok('/v1/packaging-fee-cliff' in oaJson.paths);
      assert.ok('/v1/us-compliance-guard' in oaJson.paths);
      assert.ok('/v1/china-supplier-audit' in oaJson.paths);
      assert.ok('/v1/cert-lab-verify' in oaJson.paths);
      assert.ok('/v1/us-job-posting-compliance' in oaJson.paths);
      assert.ok('/v1/promo-price-compliance' in oaJson.paths);
      assert.ok('/v1/app-sdk-privacy-diff' in oaJson.paths);
      assert.ok('/v1/max-fob-reverse-calc' in oaJson.paths);
      assert.ok('/v1/entity-domain-consistency' in oaJson.paths);
      assert.ok('/v1/oss-package-health-audit' in oaJson.paths);
      assert.ok('/v1/shopify-catalog-diff' in oaJson.paths);
      assert.ok('/v1/saas-pricing-diff' in oaJson.paths);
      assert.ok('/v1/job-board-verify' in oaJson.paths);
      assert.ok('/v1/ad-landing-drift' in oaJson.paths);
      assert.ok('/v1/unit-price-normalize' in oaJson.paths);
      assert.ok('/v1/citation-freshness-check' in oaJson.paths);
      assert.ok('/v1/local-hours-holiday-check' in oaJson.paths);
      assert.ok('/v1/serp-intent-overlap' in oaJson.paths);
      assert.ok('/v1/cross-platform-topic-echo' in oaJson.paths);
      for (const { catalog } of products) assert.ok(catalog.routePath in oaJson.paths, catalog.routePath);

      const monid = await app.request('/monid-connector.json');
      assert.equal(monid.status, 200);
      const mJson = (await monid.json()) as {
        endpoints: Array<{ price_usd: number; path: string; title?: string; description?: string }>;
      };
      assert.equal(mJson.endpoints.length, 38);
      assert.deepEqual(mJson.endpoints.map(ep => ep.path), healthJson.tools_live);
      assert.deepEqual(mJson.endpoints.slice(20).map(ep => ep.price_usd), products.map(p => p.catalog.priceUsd));
      for (const ep of mJson.endpoints) {
        assert.ok(ep.title && ep.title.length >= 10, `Monid endpoint ${ep.path} must include title`);
        assert.ok(ep.description && ep.description.length >= 60, `Monid endpoint ${ep.path} must include rich description`);
      }
      assert.equal(mJson.endpoints[0]?.price_usd, 0.12);
      assert.equal(mJson.endpoints[0]?.path, '/v1/cn-us-landed-cost');
      assert.equal(mJson.endpoints[3]?.price_usd, 0.24);
      assert.equal(mJson.endpoints[3]?.path, '/v1/china-supplier-audit');
      assert.equal(mJson.endpoints[4]?.price_usd, 0.24);
      assert.equal(mJson.endpoints[4]?.path, '/v1/cert-lab-verify');
      assert.equal(mJson.endpoints[5]?.price_usd, 0.12);
      assert.equal(mJson.endpoints[5]?.path, '/v1/us-job-posting-compliance');
      assert.equal(mJson.endpoints[6]?.price_usd, 0.12);
      assert.equal(mJson.endpoints[6]?.path, '/v1/promo-price-compliance');
      assert.equal(mJson.endpoints[7]?.price_usd, 0.12);
      assert.equal(mJson.endpoints[7]?.path, '/v1/app-sdk-privacy-diff');
      assert.equal(mJson.endpoints[8]?.price_usd, 0.03);
      assert.equal(mJson.endpoints[8]?.path, '/v1/max-fob-reverse-calc');
      assert.equal(mJson.endpoints[9]?.price_usd, 0.08);
      assert.equal(mJson.endpoints[9]?.path, '/v1/entity-domain-consistency');
      assert.equal(mJson.endpoints[10]?.price_usd, 0.04);
      assert.equal(mJson.endpoints[10]?.path, '/v1/oss-package-health-audit');
      assert.equal(mJson.endpoints[11]?.price_usd, 0.05);
      assert.equal(mJson.endpoints[11]?.path, '/v1/shopify-catalog-diff');
      assert.equal(mJson.endpoints[12]?.price_usd, 0.05);
      assert.equal(mJson.endpoints[12]?.path, '/v1/saas-pricing-diff');
      assert.equal(mJson.endpoints[13]?.price_usd, 0.06);
      assert.equal(mJson.endpoints[13]?.path, '/v1/job-board-verify');
      assert.equal(mJson.endpoints[14]?.price_usd, 0.06);
      assert.equal(mJson.endpoints[14]?.path, '/v1/ad-landing-drift');
      assert.equal(mJson.endpoints[15]?.price_usd, 0.03);
      assert.equal(mJson.endpoints[15]?.path, '/v1/unit-price-normalize');
      assert.equal(mJson.endpoints[16]?.price_usd, 0.05);
      assert.equal(mJson.endpoints[16]?.path, '/v1/citation-freshness-check');
      assert.equal(mJson.endpoints[17]?.price_usd, 0.03);
      assert.equal(mJson.endpoints[17]?.path, '/v1/local-hours-holiday-check');
      assert.equal(mJson.endpoints[18]?.price_usd, 0.04);
      assert.equal(mJson.endpoints[18]?.path, '/v1/serp-intent-overlap');
      assert.equal(mJson.endpoints[19]?.price_usd, 0.04);
      assert.equal(mJson.endpoints[19]?.path, '/v1/cross-platform-topic-echo');

      // Exhaust rate limit (maxHits=8) from a fresh IP
      let saw429 = false;
      for (let i = 0; i < 10; i += 1) {
        const r = await app.request('/v1/cn-us-landed-cost', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '192.0.2.99',
          },
          body: JSON.stringify({
            hts_code: '9503.00.0073',
            origin_country: 'CN',
            unit_fob_usd: 2.4,
            quantity: 500,
          }),
        });
        if (r.status === 429) {
          saw429 = true;
          assert.ok(r.headers.get('retry-after'));
          break;
        }
      }
      assert.equal(saw429, true, 'Expected @website/limiter to enforce 429 RATE_LIMIT_EXCEEDED');
    });
  });
});
