import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';
import { countDistinctExternalProviders } from '../src/recipes/types.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { BoundedTtlCache } from '../src/core/cache.js';
import {
  ALL_RECIPE_INGREDIENT_IDS,
  configuredRecipeRunner,
  createMonidRecipeRunner,
  createRecipeCallScope,
  RECIPE_INGREDIENTS,
  recipeSourcePolicy,
  RecipeUpstreamError,
  type RecipeCachedPayload,
  type RecipeIngredientId,
  type RecipeIngredientSpec,
  type RecipeMonidGateway,
} from '../src/core/monid-recipes.js';

function makeMockGateway(options?: {
  onCall?: (spec: Parameters<RecipeMonidGateway['runMonidRest']>[0]) => void;
  costOverride?: number;
  currency?: string;
  unresolved?: boolean;
  status?: 'COMPLETED' | 'FAILED';
  delayMs?: number;
  output?: unknown;
}): { gateway: RecipeMonidGateway; calls: Array<Parameters<RecipeMonidGateway['runMonidRest']>[0]> } {
  const calls: Array<Parameters<RecipeMonidGateway['runMonidRest']>[0]> = [];
  const gateway: RecipeMonidGateway = {
    createBudgetGuard: (usd: number) => ({ dailyUsd: usd }),
    createCircuitBreaker: () => ({ open: false }),
    async runMonidRest(spec) {
      calls.push(spec);
      options?.onCall?.(spec);
      if (options?.delayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      }
      const settledCost = options?.costOverride ?? spec.estimatedCostUsd;
      const status = options?.status ?? 'COMPLETED';
      const unresolved = options?.unresolved ?? false;
      return {
        ok: status === 'COMPLETED',
        status,
        output: options?.output ?? { ok: true, endpoint: spec.endpoint, input: spec.input },
        totalCostUsd: settledCost,
        raw: {
          cost: {
            currency: options?.currency ?? 'USD',
            value: settledCost,
          },
        },
        attempts: [
          {
            runId: 'run_test_123',
            status,
            provider: spec.provider,
            endpoint: spec.endpoint,
            unresolved,
            costUsd: settledCost,
            budgetChargedUsd: settledCost,
          },
        ],
      } as Awaited<ReturnType<RecipeMonidGateway['runMonidRest']>>;
    },
  };
  return { gateway, calls };
}

describe('Monid Recipe Ingredient Core (src/core/monid-recipes.ts)', () => {
  it('enforces fail-closed recipeSourcePolicy defaults and validates absolute gateway path + budget', () => {
    const empty = recipeSourcePolicy({});
    assert.equal(empty.configured, false);
    assert.equal(empty.enabledList.length, 0);
    assert.equal(empty.dailyUsd, 0);

    // Relative path must stay fail-closed
    const rel = recipeSourcePolicy({
      RECIPE_MONID_GATEWAY_PATH: './local-gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '5',
      RECIPE_MONID_SOURCES: 'all',
    });
    assert.equal(rel.configured, false);
    assert.equal(rel.enabledList.length, 0);

    // Zero daily budget enables ONLY $0 Tendata ingredients when SOURCES=all
    const zeroBudget = recipeSourcePolicy({
      RECIPE_MONID_GATEWAY_PATH: '/opt/monid/gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '0',
      RECIPE_MONID_SOURCES: 'all',
    });
    assert.equal(zeroBudget.configured, true);
    assert.deepEqual([...zeroBudget.enabledList].sort(), ['tendata_company_list', 'tendata_row_count']);
    assert.equal(zeroBudget.enabled.amazon_product, false);

    // Explicit allowlist + sufficient daily budget
    const subset = recipeSourcePolicy({
      RECIPE_MONID_GATEWAY_PATH: '/opt/monid/gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '0.05',
      RECIPE_MONID_SOURCES: 'amazon_product, amazon_offers, tendata_row_count',
      RECIPE_CACHE_TTL_MS: '1000', // below 60s minimum -> falls back to default 6h
    });
    assert.equal(subset.configured, true);
    assert.deepEqual([...subset.enabledList].sort(), ['amazon_offers', 'amazon_product', 'tendata_row_count']);
    assert.equal(subset.cacheTtlMs, 6 * 60 * 60 * 1000);

    // Wildcard with adequate budget enables all 143 verified ingredients across 52 providers
    const full = recipeSourcePolicy({
      RECIPE_MONID_GATEWAY_PATH: '/opt/monid/gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '10',
      RECIPE_MONID_SOURCES: '*',
      RECIPE_CACHE_TTL_MS: '900000',
    });
    assert.equal(full.enabledList.length, ALL_RECIPE_INGREDIENT_IDS.length);
    assert.equal(full.enabledList.length, 143);
    assert.equal(new Set(Object.values(RECIPE_INGREDIENTS).map((s) => s.provider)).size, 52);
    assert.equal(full.cacheTtlMs, 900_000);
  });

  it('removes only the daily limit for explicit unlimited mode, keeping source and request caps', async () => {
    const env = {
      RECIPE_MONID_GATEWAY_PATH: '/opt/monid/gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_SOURCES: 'google_patents_serper,google_patents',
    };
    for (const invalid of [undefined, '', 'Infinity', 'unlimted', '-1', '0']) {
      assert.deepEqual(recipeSourcePolicy({ ...env, RECIPE_MONID_DAILY_USD: invalid }).enabledList, []);
    }
    const policy = recipeSourcePolicy({ ...env, RECIPE_MONID_DAILY_USD: 'unlimited' });
    assert.equal(policy.dailyUsd, null);
    assert.equal(policy.enabledList.length, 2);
    const { gateway, calls } = makeMockGateway({ output: { results: [{ publicationNumber: 'US123456A1' }] } });
    let guardLimit = 0;
    gateway.createBudgetGuard = (limit) => { guardLimit = limit; return {}; };
    const runner = createMonidRecipeRunner({
      gateway, apiKey: env.RECIPE_MONID_API_KEY, dailyUsd: policy.dailyUsd, allowed: policy.enabled,
    });
    await assert.rejects(runner('amazon_search', {}), /not enabled/);
    const scope = createRecipeCallScope({ runner, maxUpstreamCostUsd: 0.001 });
    await scope.callMonid('google_patents_serper', { query: 'pouch', route: 'ibex', max_cost_usd: 99 }, { required: true });
    await assert.rejects(scope.callMonid('google_patents', { q: 'pouch' }, { required: true }), /ceiling/);
    assert.equal(guardLimit, Infinity);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.maxCost, 0.001);
    assert.deepEqual(calls[0]?.input.body, { query: 'pouch', route: 'serper', max_cost_usd: 0.001 });
  });

  it('dispatches queryParams vs body, enforces server-locked anyapi routes, strips spoofed routing fields, and caches hits at $0', async () => {
    const cache = new BoundedTtlCache<RecipeCachedPayload>({ maxEntries: 50, defaultTtlMs: 60_000 });
    const { gateway, calls } = makeMockGateway({ output: { asin: 'B09V3KXJPB', price: 39 } });
    const allowed = Object.fromEntries(ALL_RECIPE_INGREDIENT_IDS.map((id) => [id, true])) as Record<
      RecipeIngredientId,
      boolean
    >;

    const runner = createMonidRecipeRunner({
      gateway,
      apiKey: 'sk-live-test',
      dailyUsd: 5,
      allowed,
      cache,
    });

    // 1. queryParams ingredient (litescrape)
    const r1 = await runner('amazon_product', { asin: 'B09V3KXJPB', domain: 'amazon.com' });
    assert.equal(r1.cached, false);
    assert.equal(r1.usd, RECIPE_INGREDIENTS.amazon_product.unitUsd);
    assert.deepEqual(calls[0]!.input, { queryParams: { asin: 'B09V3KXJPB', domain: 'amazon.com' } });

    // 2. Cache hit returns $0 without calling gateway again
    const r1Cached = await runner('amazon_product', { domain: 'amazon.com', asin: 'B09V3KXJPB' });
    assert.equal(r1Cached.cached, true);
    assert.equal(r1Cached.usd, 0);
    assert.equal(calls.length, 1);

    // 3. Server-locked anyapi route strips caller spoofing of route / max_cost_usd / preferQuality
    const r2 = await runner('amazon_offers', {
      asin: 'B09V3KXJPB',
      region: 'amazon.com',
      route: 'expensive-spoofed-route',
      max_cost_usd: 99,
      preferQuality: true,
    });
    assert.equal(r2.route, 'badger');
    assert.deepEqual(calls[1]!.input, {
      body: {
        asin: 'B09V3KXJPB',
        region: 'amazon.com',
        route: 'badger',
        max_cost_usd: RECIPE_INGREDIENTS.amazon_offers.maxCostUsd,
      },
    });

    // 4. Nested flat objects preserved for Cloro chatgpt_ask
    await runner('chatgpt_ask', {
      prompt: 'best issue tracker',
      country: 'US',
      include: { markdown: true },
    });
    assert.deepEqual(calls[2]!.input, {
      body: {
        prompt: 'best issue tracker',
        country: 'US',
        include: { markdown: true },
      },
    });
  });

  it('halts runner fail-closed on unresolved or unverified settled cost and enforces concurrency ceiling', async () => {
    const allowed = Object.fromEntries(ALL_RECIPE_INGREDIENT_IDS.map((id) => [id, true])) as Record<
      RecipeIngredientId,
      boolean
    >;

    // Unverified over-ceiling cost triggers fail-closed halt
    const bad = makeMockGateway({ costOverride: 0.5 });
    const badRunner = createMonidRecipeRunner({
      gateway: bad.gateway,
      apiKey: 'sk-test',
      dailyUsd: 5,
      allowed,
    });
    await assert.rejects(badRunner('amazon_product', { asin: 'B09V3KXJPB' }), RecipeUpstreamError);
    // Subsequent call must immediately refuse because runner halted after unverified COMPLETED charge
    await assert.rejects(
      badRunner('amazon_product', { asin: 'B000000001' }),
      /halted after an unresolved upstream charge/i,
    );
    assert.equal(bad.calls.length, 1);

    // Concurrency ceiling test (maxConcurrent = 1)
    const slow = makeMockGateway({ delayMs: 40 });
    const limitedRunner = createMonidRecipeRunner({
      gateway: slow.gateway,
      apiKey: 'sk-test',
      dailyUsd: 5,
      allowed,
      maxConcurrent: 1,
    });
    const first = limitedRunner('amazon_product', { asin: 'B000000001' });
    await assert.rejects(
      limitedRunner('amazon_product', { asin: 'B000000002' }),
      /concurrency ceiling reached/i,
    );
    await first;

    // Disabled ingredient fails closed with 503
    const partialAllowed = { ...allowed, ebay_accepted_offers: false };
    const disabledRunner = createMonidRecipeRunner({
      gateway: slow.gateway,
      apiKey: 'sk-test',
      dailyUsd: 5,
      allowed: partialAllowed,
    });
    await assert.rejects(
      disabledRunner('ebay_accepted_offers', { query: 'Charizard' }),
      (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503,
    );

    // maxLimit row-billing defense clamps PER_RESULT limits server-side before hitting Monid gateway
    const capMock = makeMockGateway({ costOverride: 0.002 });
    const capRunner = createMonidRecipeRunner({
      gateway: capMock.gateway,
      apiKey: 'sk-test',
      dailyUsd: 5,
      allowed,
    });
    await capRunner('ahrefs_anchors', { target: 'cloudflare.com', limit: 100 });
    await capRunner('alibaba1688_search', { keyword: '支架', limit: 200 });
    assert.equal(capMock.calls[0]!.input.queryParams?.limit, 5);
    assert.equal(capMock.calls[1]!.input.body?.limit, 20);
  });

  it('does not copy private upstream diagnostics into a recipe response', async () => {
    const scope = createRecipeCallScope({
      runner: async () => { throw new RecipeUpstreamError('synthetic private upstream message'); },
      maxUpstreamCostUsd: 0.01,
    });
    assert.equal(await scope.callMonid('amazon_reviews', {}, { required: false }), null);
    await assert.rejects(scope.callMonid('amazon_product', {}, { required: true }),
      (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503 && !err.message.includes('private'));
    assert.equal(scope.receipts.length, 2);
    assert.doesNotMatch(JSON.stringify(scope.receipts), /private/);
  });

  it('enforces per-request micro-USD upstream caps, optional fallback, and cache hits in createRecipeCallScope', async () => {
    // 1. Missing runner: required throws 503, optional returns null with UNAVAILABLE receipt
    const unconfiguredScope = createRecipeCallScope({
      runner: undefined,
      maxUpstreamCostUsd: 0.01,
    });
    const opt = await unconfiguredScope.callMonid('amazon_reviews', { asin: 'B09V3KXJPB' }, { required: false });
    assert.equal(opt, null);
    assert.equal(unconfiguredScope.receipts[0]!.status, 'UNAVAILABLE');
    await assert.rejects(
      unconfiguredScope.callMonid('amazon_product', { asin: 'B09V3KXJPB' }, { required: true }),
      (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503,
    );

    // 2. Micro-USD cap prevents over-budget calls (BUDGET_GUARD_EXCEEDED for required, SKIPPED for optional)
    const cache = new BoundedTtlCache<RecipeCachedPayload>({ maxEntries: 50, defaultTtlMs: 60_000 });
    let runnerCalls = 0;
    const scope = createRecipeCallScope({
      cache,
      maxUpstreamCostUsd: 0.0012, // allows amazon_product (max 0.0002) + amazon_offers (max 0.0010), blocks chatgpt_ask (max 0.0045)
      runner: async (id) => {
        runnerCalls += 1;
        const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[id];
        return {
          ingredientId: id,
          provider: spec.provider,
          endpoint: spec.endpoint,
          route: spec.lockedRoute,
          value: id === 'amazon_product' ? { asin: 'B09V3KXJPB', price: 39 } : { offers: [{ price: 39 }] },
          usd: spec.unitUsd,
          cached: false,
          fetchedAt: new Date().toISOString(),
        };
      },
    });

    const p1 = await scope.callMonid('amazon_product', { asin: 'B09V3KXJPB' }, { required: true });
    assert.ok(p1);
    const p2 = await scope.callMonid('amazon_offers', { asin: 'B09V3KXJPB', region: 'amazon.com' }, { required: true });
    assert.ok(p2);
    assert.equal(runnerCalls, 2);
    assert.equal(scope.upstreamCostUsd, 0.001);

    // Optional expensive ingredient gets SKIPPED cleanly without throwing
    const skipped = await scope.callMonid('chatgpt_ask', { prompt: 'test' }, { required: false });
    assert.equal(skipped, null);
    assert.equal(scope.receipts.at(-1)!.status, 'SKIPPED');

    // Required expensive ingredient throws BUDGET_GUARD_EXCEEDED
    await assert.rejects(
      scope.callMonid('chatgpt_ask', { prompt: 'test' }, { required: true }),
      (err: unknown) => err instanceof RecipeUpstreamError && err.code === 'BUDGET_GUARD_EXCEEDED',
    );

    // Repeat call hits scope cache at $0 without invoking runner
    const cachedHit = await scope.callMonid('amazon_product', { asin: 'B09V3KXJPB' }, { required: true });
    assert.equal(cachedHit?.cached, true);
    assert.equal(cachedHit?.usd, 0);
    assert.equal(scope.cacheHits, 1);
    assert.equal(runnerCalls, 2);
  });

  it('clears failed dynamic import promise in configuredRecipeRunner and keeps p95-safe timeouts', async () => {
    // Slow verified endpoints must stay above observed monid_inspect p95 runtimes
    assert.ok(RECIPE_INGREDIENTS.g2_profile.timeoutMs >= 42_000);
    assert.ok(RECIPE_INGREDIENTS.chatgpt_ask.timeoutMs >= 40_000);
    assert.ok(RECIPE_INGREDIENTS.google_ai_overview.timeoutMs >= 36_000);
    assert.ok(RECIPE_INGREDIENTS.tiktok_ads.timeoutMs >= 32_000);
    assert.ok(RECIPE_INGREDIENTS.alibaba1688_detail.timeoutMs >= 30_000);
    assert.ok(RECIPE_INGREDIENTS.linkedin_company.timeoutMs >= 25_000);
    assert.ok(RECIPE_INGREDIENTS.google_search.timeoutMs > 29_445);
    assert.ok(RECIPE_INGREDIENTS.google_ads_serp.timeoutMs > 55_844);
    assert.ok(RECIPE_INGREDIENTS.dataforseo_app_store_reviews.timeoutMs > 35_965);
    assert.ok(RECIPE_INGREDIENTS.dataforseo_google_play_reviews.timeoutMs > 24_595);
    assert.ok(RECIPE_INGREDIENTS.reddit_search.timeoutMs >= 20_000);
    assert.ok(RECIPE_INGREDIENTS.amazon_product.timeoutMs >= 20_000);
    assert.ok(RECIPE_INGREDIENTS.linkedin_jobs.timeoutMs >= 16_000);
    // ADR-0016 Wave 1 high-scarcity endpoints: p95-safe timeouts + PER_RESULT maxLimit guards
    assert.ok(RECIPE_INGREDIENTS.alibaba1688_search.timeoutMs >= 85_000);
    assert.ok(RECIPE_INGREDIENTS.douyin_product_search.timeoutMs >= 65_000);
    assert.ok(RECIPE_INGREDIENTS.xiaohongshu_search.timeoutMs >= 25_000);
    assert.ok(RECIPE_INGREDIENTS.ahrefs_backlinks_stats.timeoutMs >= 25_000);
    assert.ok(RECIPE_INGREDIENTS.zillow_neighborhood.timeoutMs >= 22_000);
    assert.equal(RECIPE_INGREDIENTS.ahrefs_anchors.maxLimit, 5);
    assert.equal(RECIPE_INGREDIENTS.alibaba1688_search.maxLimit, 20);
    assert.equal(RECIPE_INGREDIENTS.booking_search.maxLimit, 10);

    // Nonexistent gateway module rejects cleanly as RecipeUpstreamError (503) and does not stick forever
    const brokenRunner = configuredRecipeRunner(undefined, {
      RECIPE_MONID_GATEWAY_PATH: '/nonexistent/unitcostlab-missing-gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '5',
      RECIPE_MONID_SOURCES: 'amazon_product',
    });
    assert.ok(brokenRunner);
    assert.equal(brokenRunner.enabledIngredients?.has('amazon_product'), true);
    assert.equal(brokenRunner.enabledIngredients?.has('g2_profile'), false);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await assert.rejects(
        brokenRunner('amazon_product', { asin: 'B09V3KXJPB' }),
        (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503,
      );
    }
  });

  it('fails closed at $0 upstream cost before dispatching optional paid ingredients when a required ingredient is disabled', async () => {
    const { gateway, calls } = makeMockGateway();
    const policy = recipeSourcePolicy({
      RECIPE_MONID_GATEWAY_PATH: '/opt/monid/gateway.mjs',
      RECIPE_MONID_API_KEY: 'sk-test',
      RECIPE_MONID_DAILY_USD: '5',
      // R07 optional ingredients are all enabled, but required g2_profile is omitted
      RECIPE_MONID_SOURCES: 'similarweb_overview,linkedin_company,linkedin_jobs,reddit_search',
    });
    const partialRunner = createMonidRecipeRunner({
      gateway,
      apiKey: 'sk-test',
      dailyUsd: policy.dailyUsd,
      allowed: policy.enabled,
    });
    assert.equal(partialRunner.enabledIngredients?.has('g2_profile'), false);
    assert.equal(partialRunner.enabledIngredients?.has('similarweb_overview'), true);

    let publicFetchCalls = 0;
    const runtime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        htsDbPath: ':memory:',
        rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
      },
      recipeRunner: partialRunner,
      recipePublicFetcher: async (url) => {
        publicFetchCalls += 1;
        return { ok: true, status: 200, finalUrl: url, contentType: 'text/plain', bodyText: '', truncated: false, bytesRead: 0, latencyMs: 1 };
      },
    });
    try {
      const r07 = RECIPES.find((r) => r.id === 'R07');
      assert.ok(r07);

      // 1. Direct recipe.execute pre-flight check
      await assert.rejects(
        r07.execute(runtime, { domain: 'slack.com', g2_slug: 'slack' }),
        (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503,
      );
      assert.equal(calls.length, 0);
      assert.equal(publicFetchCalls, 0);

      // 2. HTTP /v1/recipes/* route retains enabledIngredients metadata across per-request scope wrapping
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/recipes/saas-renewal-churn-intel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'slack.com', g2_slug: 'slack' }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { charged?: boolean; error?: string };
      assert.equal(body.charged, false);
      assert.equal(calls.length, 0);
      assert.equal(publicFetchCalls, 0);
    } finally {
      runtime.close();
    }

    // 3. Unconfigured runner on R12 fails fast before touching SEC EDGAR / public URLs
    let r12PublicCalls = 0;
    const unconfiguredRuntime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        htsDbPath: ':memory:',
      },
      recipeRunner: undefined,
      recipePublicFetcher: async (url) => {
        r12PublicCalls += 1;
        return { ok: true, status: 200, finalUrl: url, contentType: 'text/plain', bodyText: '', truncated: false, bytesRead: 0, latencyMs: 1 };
      },
    });
    try {
      const r12 = RECIPES.find((r) => r.id === 'R12');
      assert.ok(r12);
      await assert.rejects(
        r12.execute(unconfiguredRuntime, { domain: 'linear.app' }),
        (err: unknown) => err instanceof RecipeUpstreamError && err.httpStatus === 503,
      );
      assert.equal(r12PublicCalls, 0);
    } finally {
      unconfiguredRuntime.close();
    }
  });
});

it('enforces the published tier cap in addition to the 25% guard on every recipe', () => {
  for (const r of RECIPES) {
    const ceiling = r.priceUsd <= 0.25 ? 0.025 : r.priceUsd <= 0.65 ? 0.12 : 0.25;
    assert.ok(r.upstreamCostCapUsd <= Math.min(ceiling, r.priceUsd * 0.25) + 1e-9, r.id);
  }
});

it('rejects misrouted and echoed payloads before caching, retaining settled upstream spend', async () => {
  const cache = new BoundedTtlCache<RecipeCachedPayload>({ maxEntries: 50, defaultTtlMs: 60_000 });
  const payloads = [{ rating_compensation: 5 }, { input: { price: 9 } }, { price: 10, asin: 'B09V3KXJPB' }];
  const scope = createRecipeCallScope({ cache, maxUpstreamCostUsd: 0.05, runner: async id => {
    const spec = RECIPE_INGREDIENTS[id];
    return { ingredientId: id, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
      value: payloads.shift(), cached: false, fetchedAt: new Date().toISOString() };
  } });
  const call = () => scope.callMonid('amazon_product', { asin: 'B09V3KXJPB' }, { required: false });
  assert.equal(await call(), null);
  assert.equal(await call(), null);
  assert.equal((await call())?.cached, false);
  assert.equal((await call())?.cached, true);
  assert.equal(scope.upstreamCostUsd, 3 * RECIPE_INGREDIENTS.amazon_product.unitUsd);
  assert.deepEqual(scope.receipts.map(r => r.status), ['UNAVAILABLE', 'UNAVAILABLE', 'OK', 'CACHED']);
});

it('counts caches and multiple routes to the same live agency or patent index once', () => {
  const ok = (source: string, kind = 'official_live') => ({ source, kind, status: 'OK' });
  for (const same of [
    [ok('litescrape:/google/patents', 'monid'), ok('anyapi:/google.patents', 'monid'), ok('Google Patents US1234A', 'public_web')],
    [ok('SEC tickers'), ok('SEC submissions'), ok('sec_edgar:s1_submissions')],
    [ok('nhtsa:vpic_vin_decode'), ok('nhtsa:recalls_api')],
    [ok('defillama:protocol_tvl'), ok('defillama:protocol_fees'), ok('defillama:/categories', 'monid')],
    [ok('public_web:acme.test/robots.txt', 'public_web'), ok('public_web:acme.test/llms.txt', 'public_web')],
  ]) {
    assert.equal(countDistinctExternalProviders([...same, { ...same[0]!, status: 'CACHED' },
      ok('rules', 'local_rules'), { ...ok('No data'), status: 'UNAVAILABLE' }]), 1);
    assert.equal(countDistinctExternalProviders([...same, ok('Crossref')]), 2);
  }
});
