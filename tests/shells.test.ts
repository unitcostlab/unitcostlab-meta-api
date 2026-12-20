import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { BudgetGuardError } from '../src/core/cost-guard.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { RECIPE_INGREDIENTS } from '../src/core/monid-recipes.js';
import { RECIPES, r05CollectibleLiveMarketBid } from '../src/recipes/index.js';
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
  it('shares one prepaid debit across REST, aggregate MCP and dedicated MCP, and releases failed recipe attempts', async () => {
    const recipe = r05CollectibleLiveMarketBid;
    let offline = true;
    const runtime = createAppRuntime({
      configOverrides: { htsDbPath: ':memory:', ledgerDbPath: ':memory:' },
      recipeRunner: async ingredientId => {
        if (offline) throw new Error('Simulated provider outage');
        const spec = RECIPE_INGREDIENTS[ingredientId];
        const items = [620, 640, 650, 660, 675, 690].map((price, i) => ({
          title: '1999 Pokemon Base Set Charizard Holo PSA 8',
          price, currency: 'USD', sold_date: '2026-12-' + (10 + i),
        }));
        return {
          ingredientId, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
          fetchedAt: '2026-12-20T10:00:00.000Z', cached: false, value: { items },
        };
      },
    });
    try {
      const app = createHttpApp(runtime);
      const acct = runtime.creditLedger.createAccount({ label: 'test-recipe-retry', initialCredits: recipe.creditsPerCall * 2 });
      const balance = () => runtime.creditLedger.getBalanceByRawKey(acct.rawKey).creditsRemaining;
      const metrics = () => runtime.creditLedger.recipeMetrics.snapshot([recipe])[recipe.id]!;
      const request = (key: string, mcp: boolean) => ({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
          Authorization: 'Bearer ' + acct.rawKey, 'Idempotency-Key': key,
        },
        body: JSON.stringify(mcp ? {
          jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: recipe.mcpName, arguments: recipe.inputExample },
        } : recipe.inputExample),
      });
      const mcp = async (path: string, key: string) => {
        const response = await app.request(path, request(key, true));
        assert.equal(response.status, 200);
        return (await response.json() as { result: { isError?: boolean; content: { text: string }[] } }).result;
      };
      const failure = await mcp('/mcp', 'first');
      assert.equal(failure.isError, true);
      assert.equal(JSON.parse(failure.content[0]!.text).charged, false);
      assert.equal(metrics().errors_503, 1);
      assert.equal(balance(), 30);
      offline = false;
      const success = await mcp('/mcp', 'first');
      assert.notEqual(success.isError, true);
      assert.equal(JSON.parse(success.content[0]!.text).meta.recipe_id, recipe.id);
      assert.equal(balance(), 15);
      assert.equal((await app.request(recipe.routePath, request('first', false))).status, 409);
      for (const path of ['/mcp/recipes', '/mcp/recipes/' + recipe.slug]) {
        const duplicate = await mcp(path, 'first');
        assert.equal(duplicate.isError, true);
        assert.equal(JSON.parse(duplicate.content[0]!.text).error, 'DUPLICATE_IDEMPOTENCY_KEY');
      }
      assert.equal(metrics().successes, 1);
      assert.equal(balance(), 15);
      const second = await app.request(recipe.routePath, request('second', false));
      assert.equal(second.status, 200);
      assert.equal(balance(), 0);
      const duplicate = await mcp('/mcp', 'second');
      assert.equal(duplicate.isError, true);
      assert.equal(JSON.parse(duplicate.content[0]!.text).error, 'DUPLICATE_IDEMPOTENCY_KEY');
      assert.equal(metrics().attempts, 3);
      assert.equal(metrics().successes, 2);
      assert.equal(metrics().external_paid_calls, 0);
      assert.equal(balance(), 0);
    } finally {
      runtime.close();
    }
  });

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
          rateLimit: { windowMs: 60_000, maxHits: 200, maxBuckets: 1_000 },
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

    it('advertises x402 prices for mounted paid operations and omits free routes', async () => {
      const app = createHttpApp(runtime, { x402FacilitatorClient: mockFacilitator, x402SyncOnStart: true });
      const response = await app.request('/openapi.json');
      assert.equal(response.status, 200);
      const { paths } = await response.json() as {
        paths: Record<string, Record<string, Record<string, unknown>>>;
      };
      const tools = [...RECIPES, ...getStudioToolCatalog(runtime.config)];
      for (const t of tools) {
        const post = paths[t.routePath]!.post!;
        assert.deepEqual(post['x-payment-info'], {
          price: { mode: 'fixed', currency: 'USD', amount: t.priceUsd.toFixed(2) },
          protocols: [{ x402: {} }],
        }, t.routePath);
        assert.ok('402' in (post.responses as object), t.routePath);
      }
      for (const recipe of RECIPES) {
        type Branch = { required: string[] };
        type Input = {
          properties: Record<string, { example?: unknown }>;
          required?: string[];
          anyOf?: Branch[];
          oneOf?: Branch[];
        };
        const op = paths[recipe.routePath]!.post!;
        const body = op.requestBody as { content: { 'application/json': { schema: Input } } };
        const input = body.content['application/json'].schema;
        const fields = [...(input.required ?? []), ...((input.anyOf ?? input.oneOf)?.[0]?.required ?? [])];
        const minimal = Object.fromEntries(fields.map(k => [k, input.properties[k]!.example]));
        assert.ok(recipe.inputSchema.safeParse(minimal).success, recipe.slug);
      }
      const advertised = Object.values(paths).flatMap(p => Object.values(p)).filter(op => op['x-payment-info']);
      assert.equal(advertised.length, tools.length);
    });

    it('supports a full anonymous price scan while bounding repeat probes and preserving auth limits', async () => {
      const scan = createAppRuntime({
        configOverrides: {
          htsDbPath: ':memory:', ledgerDbPath: ':memory:',
          publicBaseUrl: runtime.config.publicBaseUrl, x402: runtime.config.x402,
          rateLimit: { windowMs: 60_000, maxHits: 60, maxBuckets: 1000 },
        },
      });
      const beforeSettles = settleCalls;
      try {
        const app = createHttpApp(scan, { x402FacilitatorClient: mockFacilitator, x402SyncOnStart: true });
        type Field = { const?: unknown; default?: unknown; example?: unknown };
        type Schema = { properties: Record<string, Field>; required?: string[]; anyOf?: Schema[]; oneOf?: Schema[] };
        type Operation = { requestBody: { content: { 'application/json': { schema: Schema } } } };
        const doc = await (await app.request('/openapi.json')).json() as {
          paths: Record<string, { post?: Operation; get?: { security?: unknown } }>;
        };
        const post = (path: string, payload: string, headers: Record<string, string> = {}) =>
          app.request(path, { method: 'POST', headers: {
            'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)),
            'x-real-ip': '192.0.2.60', ...headers,
          }, body: payload });
        const tools = [...RECIPES, ...getStudioToolCatalog(scan.config)];
        const failed: string[] = [];
        for (const tool of tools) {
          const path = tool.routePath;
          // x402scan first probes without a body, then samples only required fields
          // from the top level and the first anyOf/oneOf branch.
          const bare = await post(path, '');
          const schema = doc.paths[path]!.post!.requestBody.content['application/json'].schema;
          const keys = [...(schema.required ?? []), ...((schema.anyOf ?? schema.oneOf)?.[0]?.required ?? [])];
          const sample = Object.fromEntries(keys.map(key => {
            const field = schema.properties[key]!;
            return [key, field.const ?? field.default ?? field.example];
          }));
          const response = await post(path, JSON.stringify(sample));
          const challenge = response.headers.get('payment-required');
          if (bare.status !== 400 || response.status !== 402 || !challenge) {
            failed.push(path + ' ' + bare.status + '/' + response.status);
            continue;
          }
          const quote = JSON.parse(Buffer.from(challenge, 'base64').toString());
          assert.equal(quote.resource.url, scan.config.publicBaseUrl + path);
          assert.equal(quote.accepts[0].amount, String(Math.round(tool.priceUsd * 1_000_000)));
        }
        assert.deepEqual(failed, []);
        assert.equal(settleCalls, beforeSettles);
        assert.deepEqual(doc.paths['/v1/account/balance']!.get!.security, [{ apiKey: [] }]);
        assert.deepEqual(doc.paths['/health']!.get!.security, []);
        const path = tools[0]!.routePath;
        const limited = await post(path, '');
        assert.equal(limited.status, 429);
        assert.ok(limited.headers.has('retry-after'));
        // A single endpoint never receives the entire catalog's allowance.
        for (let i = 0; i < 60; i++) {
          assert.equal((await post(path, '', { 'x-real-ip': '192.0.2.61' })).status, 400);
        }
        assert.equal((await post(path, '', { 'x-real-ip': '192.0.2.61' })).status, 429);
        // Credentialed and oversized requests still share the normal limiter.
        const client = { 'x-real-ip': '192.0.2.62' };
        for (let i = 0; i < 60; i++) {
          assert.equal((await post(path, '', { ...client, 'payment-signature': 'invalid' })).status, 400);
        }
        for (const header of ['x-payment', 'x-ucl-actor-proof', 'x-zyla-proxy-secret', 'x-rapidapi-proxy-secret',
          'x-unitcostlab-rapidapi-secret', 'x-mcpize-proxy-secret', 'authorization']) {
          assert.equal((await post(path, '', { ...client, [header]: 'invalid' })).status, 429, header);
        }
        assert.equal((await post(path, ' '.repeat(4097), client)).status, 429);
        assert.equal((await post(path, '', client)).status, 400);
      } finally {
        scan.close();
      }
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
      for (const tool of [...RECIPES, ...getStudioToolCatalog(runtime.config)]) {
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
      assert.equal(runtime.metrics.paymentRequired402 - challenges, 66);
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
        endpoints: Record<string, string>;
      };
      assert.equal(claimData.status, 'claimed');
      assert.ok(claimData.api_key.startsWith('ama_live_'));
      assert.equal(claimData.credits, 5520);
      assert.equal(claimData.pack_id, 'growth_460');
      assert.equal(claimData.endpoints.mcp_recipes, runtime.config.publicBaseUrl + '/mcp/recipes');
      for (const recipe of RECIPES) {
        assert.equal(claimData.endpoints[recipe.mcpName], runtime.config.publicBaseUrl + recipe.routePath);
      }
      assert.ok(!('packaging_cliff' in claimData.endpoints));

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
      assert.equal(listJson.result?.tools?.length, 66);
      assert.deepEqual(
        listJson.result?.tools?.map((t) => t.name),
        [
          ...RECIPES.map(r => r.mcpName),
          'calculate_cn_us_landed_cost',
          'check_us_product_compliance',
          'audit_china_supplier',
          'verify_product_cert_and_lab',
          'check_entity_domain_consistency',
          'audit_oss_package_health',
          'diff_shopify_catalog',
          'diff_saas_pricing',
          'verify_job_board_listing',
          'check_citation_freshness',
          'check_local_hours_holiday',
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
            name: RECIPES[0]!.mcpName,
            arguments: RECIPES[0]!.inputExample,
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
      const healthJson = await healthz.json() as { version: string; tools_live: string[]; recipes_live: string[] };
      assert.equal(healthJson.version, '2.0.0');
      assert.equal(healthJson.tools_live.length, 16);
      assert.equal(healthJson.recipes_live.length, 50);
      assert.deepEqual(healthJson.recipes_live, RECIPES.map(r => r.routePath));

      const root = await app.request('/');
      assert.equal(root.status, 200);
      const rootJson = (await root.json()) as {
        version: string;
        recipes: Array<{ path: string }>;
        endpoints: Array<{ path: string; title?: string; description?: string; tags?: string[] }>;
      };
      assert.equal(rootJson.version, '2.0.0');
      assert.equal(rootJson.endpoints.length, 16);
      assert.deepEqual(rootJson.recipes.map(ep => ep.path), healthJson.recipes_live);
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
      const operations = [...healthJson.recipes_live, ...healthJson.tools_live];
      assert.deepEqual(Object.keys(oaJson.paths), [...operations, '/v1/account/balance', '/health']);
      const live = await app.request('/openapi/live-data.json');
      assert.equal(live.status, 200);
      const liveDoc = await live.json() as typeof oaJson;
      assert.deepEqual(Object.keys(liveDoc.paths), operations);
      for (const path of operations) assert.deepEqual(liveDoc.paths[path], oaJson.paths[path], path);

      const monid = await app.request('/monid-connector.json');
      assert.equal(monid.status, 200);
      const mJson = (await monid.json()) as {
        endpoints: Array<{ price_usd: number; path: string; title?: string; description?: string }>;
      };
      assert.equal(mJson.endpoints.length, 66);
      assert.deepEqual(mJson.endpoints.map(ep => ep.path), operations);
      assert.deepEqual(mJson.endpoints.map(ep => [ep.path, ep.price_usd]), [
        ...RECIPES.map(r => [r.routePath, r.priceUsd]),
        ['/v1/cn-us-landed-cost', 0.12],
        ['/v1/us-compliance-guard', 0.12],
        ['/v1/china-supplier-audit', 0.24],
        ['/v1/cert-lab-verify', 0.24],
        ['/v1/entity-domain-consistency', 0.08],
        ['/v1/oss-package-health-audit', 0.04],
        ['/v1/shopify-catalog-diff', 0.05],
        ['/v1/saas-pricing-diff', 0.05],
        ['/v1/job-board-verify', 0.06],
        ['/v1/citation-freshness-check', 0.05],
        ['/v1/local-hours-holiday-check', 0.03],
        ...products.map(({ catalog }) => [catalog.routePath, catalog.priceUsd]),
      ]);
      for (const ep of mJson.endpoints) {
        assert.ok(ep.title && ep.title.length >= 10, `Monid endpoint ${ep.path} must include title`);
        assert.ok(ep.description && ep.description.length >= 60, `Monid endpoint ${ep.path} must include rich description`);
      }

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
