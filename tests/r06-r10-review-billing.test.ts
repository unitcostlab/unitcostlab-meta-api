import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { loadConfig } from '../src/config.js';
import { RECIPE_INGREDIENTS } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { r06 } from '../src/recipes/r06-app-release-review-triage.js';
import { r10 } from '../src/recipes/r10-local-storefront-reputation.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';
const config = loadConfig();
const memory = { ledgerDbPath: ':memory:', htsDbPath: ':memory:' };
const offline = async () => { throw Error('offline timeout'); };
const json = { 'Content-Type': 'application/json' };

for (const recipe of [r06, r10]) {
  test(recipe.id + ' REST rejects input before any lookup, debits only usable evidence, and leaves failed calls free', async t => {
    let fixture = 'timeout', calls = 0;
    const runtime = createAppRuntime({
      configOverrides: { ...memory, auth: { ...config.auth, required: true } },
      recipePublicFetcher: async url => {
        if (fixture !== 'success' || !url.startsWith('https://itunes.apple.com/lookup?')) return offline();
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', truncated: false,
          bodyText: JSON.stringify({ results: [{ trackId: r06.inputExample.app_id, version: '1.2', wrapperType: 'software' }] }) };
      }, holidayApiFetcher: offline, officialCalendarFetcher: offline,
      recipeRunner: async (ingredientId, params) => {
        calls++;
        if (fixture === 'timeout') throw Error('upstream timeout');
        const spec = RECIPE_INGREDIENTS[ingredientId];
        const other = fixture === 'mismatch';
        const value = ingredientId === 'google_maps_reviews' ? [
          { place_id: other ? 'wrong' : params.place, review_id: 'a', rating: 2, text: 'Slow' },
        ] : ingredientId === 'yelp_reviews' ? { business_id: params.place_id,
          reviews: [{ id: 'y1', rating: 4, text: 'Fast' }] }
          : ingredientId === 'app_store_product' ? { version_history: [{ version: '1.2' }] } :
          { search_parameters: { ...params, product_id: other ? 'wrong' : params.product_id },
            reviews: [{ id: 'a', rating: 2, text: 'Slow', version: '1.2' }] };
        return { ingredientId, provider: spec.provider, endpoint: spec.endpoint, cached: false,
          value, usd: spec.unitUsd, fetchedAt: new Date().toISOString() };
      },
    });
    t.after(() => runtime.close());
    const app = createHttpApp(runtime);
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'offline review tests', initialCredits: 45 });
    const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
    const send = (data: object) => app.request(recipe.routePath, { method: 'POST',
      headers: { ...json, Authorization: 'Bearer ' + rawKey }, body: JSON.stringify(data) });
    const invalid = recipe === r06 ? { app_id: 'http://localhost' } :
      { ...recipe.inputExample, official_url: 'https://127.0.0.1', business_name: 'A', target_date: '2026-01-01' };
    assert.equal((await send(invalid)).status, 400);
    assert.equal(calls, 0);
    for (fixture of ['timeout', 'mismatch', 'single']) {
      runtime.recipeCache.clear();
      const res = await send(recipe.inputExample);
      const error = await res.json() as Record<string, unknown>;
      assert.equal(res.status, 503, JSON.stringify(error));
      assert.equal(error.charged, false);
      assert.equal(error.error, 'UPSTREAM_UNAVAILABLE');
      assert.equal(balance(), 45);
    }
    runtime.recipeCache.clear();
    fixture = 'success';
    const success = await send(recipe === r10 ? { place_id: r10.inputExample.place_id, yelp_place_id: 'mock-yelp' } : recipe.inputExample);
    assert.equal(success.status, 200, await success.clone().text());
    assert.equal(recipe.outputSchema.parse(await success.json()).meta.recipe_id, recipe.id);
    assert.equal(balance(), 30);
  });

  test(recipe.id + ' x402 quotes $0.15, verifies a synthetic signature and never settles upstream timeout', async t => {
    let settles = 0, verifies = 0;
    const payer = '0x2222222222222222222222222222222222222222';
    const payTo = '0x1111111111111111111111111111111111111111';
    const network = 'eip155:8453';
    const facilitator: FacilitatorClient = {
      async getSupported() { return { kinds: [{ x402Version: 2, scheme: 'exact', network }],
        extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } }; },
      async verify() { verifies++; return { isValid: true, payer }; },
      async settle() { settles++; return { success: true, transaction: '0xabc', network, payer }; },
    };
    const runtime = createAppRuntime({
      configOverrides: { ...memory,
        x402: { ...config.x402, enabled: true, network, payTo, facilitatorUrl: 'https://facilitator.test' } },
      recipeRunner: offline, recipePublicFetcher: offline, holidayApiFetcher: offline, officialCalendarFetcher: offline,
    });
    t.after(() => runtime.close());
    const app = createHttpApp(runtime, { x402FacilitatorClient: facilitator, x402SyncOnStart: true });
    const send = (headers: Record<string, string>) => app.request(recipe.routePath,
      { method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(recipe.inputExample) });
    const quote = await send({});
    assert.equal(quote.status, 402);
    const header = quote.headers.get('payment-required');
    assert.ok(header && Buffer.byteLength(header) < 15.5 * 1024);
    const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
    assert.equal(decoded.accepts[0].amount, '150000');
    const signature = Buffer.from(JSON.stringify({ x402Version: 2, accepted: decoded.accepts[0],
      resource: decoded.resource, payload: {} })).toString('base64');
    const failed = await send({ 'PAYMENT-SIGNATURE': signature });
    assert.equal(failed.status, 503, await failed.clone().text());
    assert.equal((await failed.json() as { charged: boolean }).charged, false);
    assert.equal(verifies, 1);
    assert.equal(settles, 0);
  });
}
