import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { validateDiscoveryExtension, type BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import type { FacilitatorClient } from '@x402/core/server';
import { loadConfig } from '../src/config.js';
import {
  RECIPE_INGREDIENTS,
  type IngredientParams,
  type RecipeIngredientId,
  type RecipeIngredientRunner,
  type RecipeIngredientSpec,
} from '../src/core/monid-recipes.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import {
  compileRecipeMcpDescription,
  compileRecipeSkillFrontmatterDescription,
  RECIPES,
} from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { buildRecipeX402RoutesConfig } from '../src/shells/x402-middleware.js';

process.env.LOG_SILENT = '1';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const defaults = loadConfig();
const MCP_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream',
};
const COERCIVE_PATTERN = /\b(must always call|always invoke|you must call|mandatory to call)\b/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(res: Response): Promise<any> {
  return res.json();
}

function makeMockRecipeRunner(overrides?: Partial<Record<RecipeIngredientId, (params: IngredientParams) => unknown>>): {
  runner: RecipeIngredientRunner;
  callCounts: Map<RecipeIngredientId, number>;
} {
  const callCounts = new Map<RecipeIngredientId, number>();

  const defaults: Partial<Record<RecipeIngredientId, (params: IngredientParams) => unknown>> = {
    amazon_product: (params) => ({
      asin: params.asin ?? 'B09V3KXJPB',
      title: 'Stainless Steel Insulated Travel Tumbler 20oz BPA Free',
      brand: 'PeakSip',
      price: 29.99,
      rating: 4.5,
      ratings_total: 1240,
      category: 'Kitchen & Dining',
      dimensions: '8.2 x 3.4 x 3.4 inches',
      weight: '0.85 pounds',
      bullet_points: [
        'Double-wall vacuum insulated stainless steel keeps drinks cold for 24 hours',
        'Fits standard car cup holders and dishwasher safe lid',
      ],
    }),
    amazon_offers: () => ({
      offers: [
        { seller_name: 'PeakSip Direct', price: 29.99, is_fba: true, is_buybox_winner: true },
        { seller_name: 'FastRetail FBA', price: 31.5, is_fba: true },
        { seller_name: 'ValueGoods', price: 32.0, is_fba: false },
      ],
    }),
    amazon_reviews: () => ({
      reviews: [
        { rating: 2, title: 'Lid leak issue', body: 'The silicone gasket leaked after two weeks and lid broke.' },
        { rating: 1, title: 'Arrived cracked', body: 'Item arrived cracked with damaged packaging and missing straw.' },
        { rating: 5, title: 'Great tumbler', body: 'Keeps coffee hot all morning.' },
      ],
    }),
    alibaba1688_detail: () => ({
      data: {
        price: 35.75, // ~ $5.00 USD at 7.15 CNY/USD
        moq: 500,
      },
    }),
    linkedin_company: () => ({
      name: 'Anker Innovations',
      employee_count: 3500,
      website: 'https://anker.com',
      headquarters: 'Shenzhen, Guangdong, CN',
      industry: 'Consumer Electronics',
      description: 'Global leader in charging technology and smart home devices.',
    }),
    linkedin_jobs: () => ({
      jobs: [
        { title: 'Senior Supply Chain Manager' },
        { title: 'Hardware Reliability Engineer' },
        { title: 'Amazon Marketplace Specialist' },
      ],
    }),
    similarweb_overview: () => ({
      monthly_visits: 4_850_000,
      global_rank: 11_240,
    }),
    tendata_company_list: () => ({
      total: 4,
      rows: [{ company_name: 'ANKER INNOVATIONS TECHNOLOGY CO LTD' }],
    }),
    tendata_row_count: () => ({
      total: 248,
    }),
    facebook_ads: () => ({
      ads: [
        {
          id: 'meta-101',
          snapshot: {
            title: 'Titanium Wallet Only $79 — Save 40% Today',
            body: { text: 'Limited time $79 sale — use code SAVE40 for free shipping.' },
            cta_text: 'Shop Now',
            link_url: 'https://ridge.com/products/titanium-wallet',
            creation_time: Math.floor((Date.now() - 45 * 86_400_000) / 1000),
          },
        },
        {
          id: 'meta-102',
          snapshot: {
            title: 'Slim Wallet Built For Life',
            body: { text: 'Over 3 million sold — RFID blocking minimalist wallet.' },
            cta_text: 'Learn More',
            link_url: 'https://ridge.com/products/titanium-wallet',
            creation_time: Math.floor((Date.now() - 12 * 86_400_000) / 1000),
          },
        },
      ],
    }),
    google_ads_company: () => ({
      ads: [
        {
          id: 'gads-201',
          headline: 'Ridge Wallet Official Store — $79',
          description: 'Compare slim metal wallets with 99-day trial.',
          landing_url: 'https://ridge.com/products/titanium-wallet',
          start_date: new Date(Date.now() - 32 * 86_400_000).toISOString(),
        },
      ],
    }),
    google_ads_serp: () => ({
      ads: [
        {
          id: 'gads-serp-201',
          title: 'Ridge Wallet Official Store — $79',
          description: 'Compare slim metal wallets with 99-day trial.',
          link: 'https://ridge.com/products/titanium-wallet',
        },
      ],
    }),
    tiktok_ads: () => ({
      ads: [
        {
          id: 'tt-301',
          title: 'Ditch your bulky wallet',
          description: 'See why creators switched to titanium.',
          landing_url: 'https://ridge.com/products/titanium-wallet',
          start_date: new Date(Date.now() - 18 * 86_400_000).toISOString(),
        },
      ],
    }),
    google_search: () => ({
      organic_results: [
        { position: 1, link: 'https://linear.app/features', title: 'Linear — Plan and build products' },
        { position: 2, link: 'https://www.atlassian.com/software/jira', title: 'Jira Issue Tracker' },
        { position: 3, link: 'https://shortcut.com/', title: 'Shortcut Project Management' },
      ],
    }),
    google_ai_overview: () => ({
      text: 'Top issue trackers for software teams include Linear, Jira, and Shortcut. Linear is favored by fast-moving startups.',
      sources: [
        { url: 'https://linear.app/features' },
        { url: 'https://www.atlassian.com/software/jira' },
      ],
    }),
    chatgpt_ask: () => ({
      text: 'Linear (https://linear.app) and Shortcut (https://shortcut.com) are top modern alternatives to Jira for software teams.',
      citations: [{ url: 'https://linear.app/switch' }, { url: 'https://shortcut.com/' }],
    }),
    ebay_accepted_offers: () => ({
      items: [
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 620, currency: 'USD', sold_date: '2026-12-10' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8 NM-MT', price: 640, currency: 'USD', sold_date: '2026-12-11' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 650, currency: 'USD', sold_date: '2026-12-12' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 660, currency: 'USD', sold_date: '2026-12-13' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 675, currency: 'USD', sold_date: '2026-12-14' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 690, currency: 'USD', sold_date: '2026-12-15' },
        // Noise items that must be deterministically stripped:
        { title: '1999 Pokemon Charizard Proxy Custom Foil PSA 8', price: 45, currency: 'USD' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 10 Gem Mint', price: 9500, currency: 'USD' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 500, currency: 'GBP' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8 World Championships', price: 90, currency: 'USD' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8 Shilled Outlier', price: 4200, currency: 'USD' },
      ],
    }),
    ebay_search: () => ({
      items: [
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 730, currency: 'USD' },
        { title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: 760, currency: 'USD' },
      ],
    }),
  };

  const runner: RecipeIngredientRunner = async (ingredientId, params) => {
    callCounts.set(ingredientId, (callCounts.get(ingredientId) ?? 0) + 1);
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[ingredientId];
    const fn = overrides?.[ingredientId] ?? defaults[ingredientId];
    if (!fn) {
      throw new Error(`No mock defined for ${ingredientId}`);
    }
    const value = fn(params);
    return {
      ingredientId,
      provider: spec.provider,
      endpoint: spec.endpoint,
      route: spec.lockedRoute,
      value,
      usd: spec.unitUsd,
      cached: false,
      fetchedAt: '2026-12-20T10:00:00.000Z',
    };
  };

  return { runner, callCounts };
}

function makeMockPublicFetcher(
  pages: Record<string, { status: number; body: string; contentType?: string }>,
): NonNullable<AppRuntime['recipePublicFetcher']> {
  return async (url: string) => {
    const exact = pages[url];
    if (exact) {
      return {
        ok: exact.status >= 200 && exact.status < 300,
        status: exact.status,
        finalUrl: url,
        contentType: exact.contentType ?? 'text/html',
        bodyText: exact.body,
        truncated: false,
        bytesRead: Buffer.byteLength(exact.body, 'utf8'),
        latencyMs: 5,
      };
    }
    return {
      ok: false,
      status: 404,
      finalUrl: url,
      contentType: 'text/plain',
      bodyText: 'Not Found',
      truncated: false,
      bytesRead: 9,
      latencyMs: 5,
    };
  };
}

describe('Flagship Live-Data Recipes R01–R12 (End-to-End Integration)', () => {
  const { runner, callCounts } = makeMockRecipeRunner();
  const publicFetcher = makeMockPublicFetcher({
    'https://ridge.com/products/titanium-wallet': {
      status: 200,
      body:
        '<html><head><title>Titanium Wallet | Ridge</title>' +
        '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Titanium Wallet","offers":{"@type":"Offer","price":"125.00","priceCurrency":"USD","availability":"https://schema.org/OutOfStock"}}</script>' +
        '</head><body><h1>Titanium Wallet</h1><span class="price">$125.00</span><p>Currently Out of Stock</p></body></html>',
    },
    'https://linear.app/robots.txt': {
      status: 200,
      contentType: 'text/plain',
      body: 'User-agent: *\nAllow: /\n',
    },
    'https://linear.app/llms.txt': {
      status: 200,
      contentType: 'text/plain',
      body: '# Linear\n> Product planning platform.\n',
    },
  });

  const runtime = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:',
      htsDbPath: ':memory:',
      rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
    },
    recipeRunner: runner,
    recipePublicFetcher: publicFetcher,
  });

  // Stub live DNS/RDAP inside entityDomainConsistencyService so R02 runs 100% deterministically offline
  const origDomainCheck = runtime.entityDomainConsistencyService.check.bind(runtime.entityDomainConsistencyService);
  runtime.entityDomainConsistencyService.check = async (input) => {
    void origDomainCheck;
    return {
      output: {
        verdict: 'CONSISTENT',
        domain_evidence: {
          domain: input.website_domain ?? 'anker.com',
          domain_age_days: 3820,
          has_mx: true,
          has_spf: true,
          has_dmarc: true,
        },
        sanctions_check: {
          screened: true,
          matched_lists: [],
        },
      },
      upstreamCostUsd: 0,
      responseBytes: 128,
    } as unknown as Awaited<ReturnType<typeof origDomainCheck>>;
  };

  const app = createHttpApp(runtime);
  after(() => runtime.close());

  it('R01: fuses live Amazon product/offers/reviews/1688 with FBA cliffs, USITC tariffs, compliance & max FOB, and caches repeat calls at $0', async () => {
    const res = await app.request('/v1/recipes/amazon-asin-profit-compliance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asin: 'B09V3KXJPB',
        amazon_domain: 'amazon.com',
        origin_country: 'CN',
        quantity: 500,
        target_margin_pct: 25,
        include_reviews: true,
        alibaba_1688_url: 'https://detail.1688.com/offer/1234567890.html',
      }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-recipe-id'), 'R01');
    const data = await readJson(res);

    assert.equal(data.meta.recipe_id, 'R01');
    assert.equal(data.market_snapshot.asin, 'B09V3KXJPB');
    assert.equal(data.market_snapshot.retail_price_usd, 29.99);
    assert.equal(data.market_snapshot.fba_sellers_count, 2);
    assert.equal(data.market_snapshot.active_offers_count, 3);
    assert.equal(data.economics.quoted_fob_usd, 5);
    assert.equal(data.economics.quoted_fob_source, 'MONID_1688_LIVE');
    assert.ok(data.economics.max_allowable_fob_usd > 0);
    assert.ok(data.compliance_and_risk.review_pain_themes.length >= 1, 'Low-star reviews should cluster defect themes');
    assert.ok(data.meta.upstream_cost_usd > 0 && data.meta.upstream_cost_usd <= 0.015);
    assert.equal(data.meta.cache_hits, 0);

    // Repeat identical call hits local recipeCache at $0 upstream cost
    const callsBefore = callCounts.get('amazon_product') ?? 0;
    const res2 = await app.request('/v1/recipes/amazon-asin-profit-compliance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asin: 'B09V3KXJPB',
        amazon_domain: 'amazon.com',
        origin_country: 'CN',
        quantity: 500,
        target_margin_pct: 25,
        include_reviews: true,
        alibaba_1688_url: 'https://detail.1688.com/offer/1234567890.html',
      }),
    });
    assert.equal(res2.status, 200);
    const data2 = await readJson(res2);
    assert.equal(data2.meta.upstream_cost_usd, 0);
    assert.ok(data2.meta.cache_hits >= 4);
    assert.equal(callCounts.get('amazon_product'), callsBefore);
  });

  it('R01: returns COMPLIANCE_HOLD when live Amazon listing triggers high-severity compliance violations', async () => {
    const risky = makeMockRecipeRunner({
      amazon_product: () => ({
        asin: 'B0RISK0001',
        title: 'FDA Approved Miracle Kids Sleep Cure Drops for Children under 3',
        brand: 'RiskyBrand',
        price: 24.99,
        rating: 4.1,
        ratings_total: 150,
        category: 'Health & Household',
        dimensions: '4 x 2 x 2 inches',
        weight: '0.2 pounds',
        bullet_points: [
          'Cures insomnia and anxiety overnight — guaranteed FDA approved clinical formula',
          'Safe for infants and toddlers ages 1-3',
        ],
      }),
    });
    const rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: risky.runner,
    });
    const riskyApp = createHttpApp(rt);
    try {
      const res = await riskyApp.request('/v1/recipes/amazon-asin-profit-compliance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ asin: 'B0RISK0001' }),
      });
      assert.equal(res.status, 200);
      const body = await readJson(res);
      assert.equal(body.verdict, 'COMPLIANCE_HOLD');
      assert.equal(body.compliance_and_risk.risk_level, 'HIGH');
      assert.ok(
        body.compliance_and_risk.listing_violation_codes.length >= 1 || body.compliance_and_risk.cpsc_recall_hits >= 1,
      );
    } finally {
      rt.close();
    }
  });

  it('R02: verifies healthy operating supplier (PASS_VERIFIED_OPERATING) and blocks sanctioned / mismatched counterparty (HOLD_SANCTIONS_OR_HIGH_RISK)', async () => {
    const okRes = await app.request('/v1/recipes/company-live-due-diligence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'anker.com',
        company_name: 'Anker Innovations',
        country: 'CN',
        include_trade_signals: true,
      }),
    });
    assert.equal(okRes.status, 200);
    const okData = await readJson(okRes);
    assert.equal(okData.verdict, 'PASS_LOW_RISK');
    assert.equal(okData.entity_profile.employee_count, 3500);
    assert.equal(okData.entity_profile.open_jobs_count, 3);
    assert.equal(okData.entity_profile.monthly_web_visits, 4_850_000);
    assert.equal(okData.entity_profile.customs_trade_rows, 248);
    assert.equal(okData.infrastructure_and_sanctions.sanctions_hit, false);
    assert.ok(okData.meta.upstream_cost_usd <= 0.025);

    // Sanctions hit + domain mismatch test
    const badRunner = makeMockRecipeRunner({
      linkedin_company: () => ({
        name: 'Shady Shell Trading',
        employee_count: 500,
        website: 'https://other-real-company.com',
      }),
      similarweb_overview: () => ({ monthly_visits: 120, global_rank: 9_999_999 }),
    });
    const badRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: badRunner.runner,
    });
    badRt.sanctionsStore.screen = () =>
      [
        {
          list: 'OFAC_SDN',
          matched_name: 'SHADY SHELL TRADING CO',
          match_score: 0.96,
        },
      ] as unknown as ReturnType<typeof badRt.sanctionsStore.screen>;
    badRt.entityDomainConsistencyService.check = async (input) => ({
      output: {
        verdict: 'HIGH_RISK',
        domain_evidence: { domain: input.website_domain ?? 'shady-shell.biz', domain_age_days: 35, has_mx: false, has_spf: false, has_dmarc: false },
        sanctions_check: { screened: true, matched_lists: ['OFAC_SDN'] },
      },
      upstreamCostUsd: 0,
      responseBytes: 128,
    }) as unknown as Awaited<ReturnType<typeof badRt.entityDomainConsistencyService.check>>;
    const badApp = createHttpApp(badRt);
    try {
      const badRes = await badApp.request('/v1/recipes/company-live-due-diligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'shady-shell.biz', company_name: 'Shady Shell Trading' }),
      });
      assert.equal(badRes.status, 200);
      const badData = await readJson(badRes);
      assert.equal(badData.verdict, 'HIGH_RISK_HOLD');
      assert.equal(badData.infrastructure_and_sanctions.sanctions_hit, true);
      assert.ok(badData.cross_source_conflicts.some((c: string) => /Domain mismatch/i.test(c)));
      assert.ok(badData.cross_source_conflicts.some((c: string) => /Young domain/i.test(c)));
    } finally {
      badRt.close();
    }
  });

  it('R03: aggregates live Meta/Google/TikTok ads and detects live landing-page price/stock/promo drift', async () => {
    const res = await app.request('/v1/recipes/competitor-ad-and-landing-intel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brand_or_domain: 'ridge.com',
        country: 'US',
        platforms: ['meta', 'google', 'tiktok'],
        verify_landing_pages: true,
      }),
    });
    assert.equal(res.status, 200);
    const data = await readJson(res);
    assert.equal(data.meta.recipe_id, 'R03');
    assert.equal(data.channel_coverage.total_unique_ads, 4);
    assert.equal(data.channel_coverage.meta_active_ads, 2);
    assert.equal(data.channel_coverage.google_active_ads, 1);
    assert.equal(data.channel_coverage.tiktok_active_ads, 1);
    assert.ok(data.channel_coverage.longest_running_days >= 40);
    assert.ok(data.landing_page_audits.length >= 1);
    assert.ok(data.landing_page_audits[0].conflict_count >= 1);
    assert.equal(data.verdict, 'ACTIVE_TESTING');
    assert.ok(data.meta.upstream_cost_usd <= 0.01);
  });

  it('R04: measures STRONG_GEO, CRAWLER_BLOCKED, and SEO_ONLY_AI_BLIND accurately', async () => {
    // 1. STRONG_GEO
    const res = await app.request('/v1/recipes/geo-ai-search-visibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brand_domain: 'linear.app',
        queries: ['best issue tracker for software teams'],
        brand_aliases: ['Linear'],
        country: 'US',
        check_site_crawler_access: true,
      }),
    });
    assert.equal(res.status, 200);
    const strong = await readJson(res);
    assert.equal(strong.verdict, 'STRONG_GEO');
    assert.ok(strong.geo_score_0_to_100 >= 70);
    assert.equal(strong.crawler_readiness.llms_txt_present, true);
    assert.deepEqual(strong.crawler_readiness.blocked_ai_crawlers, []);
    assert.ok(strong.meta.upstream_cost_usd <= 0.025);

    // 2. CRAWLER_BLOCKED (robots.txt blocks GPTBot) + SEO_ONLY_AI_BLIND
    const blindRunner = makeMockRecipeRunner({
      google_search: () => ({
        organic_results: [{ position: 2, link: 'https://acme.dev/docs', title: 'Acme Dev' }],
      }),
      google_ai_overview: () => ({
        text: 'RivalOne and RivalTwo dominate this category.',
        sources: [{ url: 'https://rivalone.com/guide' }],
      }),
      chatgpt_ask: () => ({
        text: 'Consider RivalOne (https://rivalone.com) for best results.',
        citations: [{ url: 'https://rivalone.com' }],
      }),
    });
    const blockedRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: blindRunner.runner,
      recipePublicFetcher: makeMockPublicFetcher({
        'https://acme.dev/robots.txt': {
          status: 200,
          contentType: 'text/plain',
          body: 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n',
        },
      }),
    });
    const blockedApp = createHttpApp(blockedRt);
    try {
      const blockedRes = await blockedApp.request('/v1/recipes/geo-ai-search-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_domain: 'acme.dev',
          queries: ['best acme tool'],
          check_site_crawler_access: true,
        }),
      });
      assert.equal(blockedRes.status, 200);
      const blocked = await readJson(blockedRes);
      assert.equal(blocked.verdict, 'CRAWLER_BLOCKED');
      assert.ok(blocked.crawler_readiness.blocked_ai_crawlers.includes('GPTBot'));
      assert.ok(blocked.crawler_readiness.blocked_ai_crawlers.includes('PerplexityBot'));

      // Disable crawler check -> verdict becomes SEO_ONLY_AI_BLIND
      const seoOnlyRes = await blockedApp.request('/v1/recipes/geo-ai-search-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_domain: 'acme.dev',
          queries: ['best acme tool'],
          check_site_crawler_access: false,
        }),
      });
      assert.equal(seoOnlyRes.status, 200);
      const seoOnly = await readJson(seoOnlyRes);
      assert.equal(seoOnly.verdict, 'SEO_ONLY_AI_BLIND');
    } finally {
      blockedRt.close();
    }
  });

  it('R05: deterministically strips proxies, wrong grades, non-USD, caller exclusions & IQR outliers and computes ACCEPT_ASK / COUNTER_OFFER / PASS_OVERPRICED / HOLD_THIN_COMPS', async () => {
    // 1. COUNTER_OFFER when asking_price_usd is slightly above max_safe_buy_usd
    const counterRes = await app.request('/v1/recipes/collectible-live-market-bid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_query: '1999 Pokemon Base Set Charizard Holo',
        grade: 'PSA 8',
        exclude_terms: ['World Championships'],
        asking_price_usd: 520,
        platform_fee_pct: 13.25,
        shipping_usd: 12,
        safety_margin_pct: 15,
      }),
    });
    assert.equal(counterRes.status, 200);
    const counter = await readJson(counterRes);
    assert.equal(counter.sold_comps.raw_records_fetched, 11);
    assert.equal(counter.sold_comps.clean_comps_count, 6);
    assert.equal(counter.sold_comps.excluded_breakdown.non_usd_or_invalid_price, 1);
    assert.equal(counter.sold_comps.excluded_breakdown.noise_proxy_reprint_lot, 1);
    assert.equal(counter.sold_comps.excluded_breakdown.wrong_grade, 1);
    assert.equal(counter.sold_comps.excluded_breakdown.caller_excluded, 1);
    assert.equal(counter.sold_comps.excluded_breakdown.iqr_outlier, 1);
    assert.equal(counter.verdict, 'COUNTER_OFFER');
    assert.ok(counter.bid_decision.max_safe_buy_usd < 520);
    assert.ok(counter.active_market.ask_vs_sold_premium_pct !== null && counter.active_market.ask_vs_sold_premium_pct > 0);

    // 2. ACCEPT_ASK when ask <= max_safe_buy_usd
    const acceptRes = await app.request('/v1/recipes/collectible-live-market-bid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_query: '1999 Pokemon Base Set Charizard Holo',
        grade: 'PSA 8',
        exclude_terms: ['World Championships'],
        asking_price_usd: 400,
      }),
    });
    assert.equal(acceptRes.status, 200);
    assert.equal((await readJson(acceptRes)).verdict, 'ACCEPT_ASK');

    // 3. PASS_OVERPRICED when ask > 1.25 * max_safe_buy_usd
    const passRes = await app.request('/v1/recipes/collectible-live-market-bid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_query: '1999 Pokemon Base Set Charizard Holo',
        grade: 'PSA 8',
        exclude_terms: ['World Championships'],
        asking_price_usd: 950,
      }),
    });
    assert.equal(passRes.status, 200);
    assert.equal((await readJson(passRes)).verdict, 'PASS_OVERPRICED');

    // 4. HOLD_THIN_COMPS when < 3 clean comps survive
    const thinRunner = makeMockRecipeRunner({
      ebay_search: () => ({ items: [{ title: 'Rare Card PSA 8', price: 360, currency: 'USD' }] }),
      ebay_accepted_offers: () => ({
        items: [{ title: 'Rare Card PSA 8', price: 300, currency: 'USD' }],
      }),
    });
    const thinRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: thinRunner.runner,
    });
    const thinApp = createHttpApp(thinRt);
    try {
      const thinRes = await thinApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_query: 'Rare Card', grade: 'PSA 8', asking_price_usd: 200 }),
      });
      assert.equal(thinRes.status, 200);
      assert.equal((await readJson(thinRes)).verdict, 'HOLD_THIN_COMPS');
    } finally {
      thinRt.close();
    }
  });

  it('enforces strict $0.00 billing on 400/401/402/409/503 across REST, Stripe prepaid credits, and Remote MCP', async () => {
    const authRt = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        htsDbPath: ':memory:',
        auth: { ...defaults.auth, required: true },
        rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
      },
      recipeRunner: runner,
      recipePublicFetcher: publicFetcher,
    });
    const authApp = createHttpApp(authRt);
    try {
      // Provision key with 35 credits (enough for 1x R05 = 15 cr, then 1x R01 = 20 cr -> 0 left)
      const issued = authRt.creditLedger.createAccount({
        label: 'recipe-test-buyer',
        initialCredits: 35,
      });
      const authHeader = { Authorization: `Bearer ${issued.rawKey}`, 'Content-Type': 'application/json' };

      // 400 validation error -> $0 charged
      const badJson = await authApp.request('/v1/recipes/amazon-asin-profit-compliance', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ asin: 'BAD' }),
      });
      assert.equal(badJson.status, 400);
      assert.equal((await readJson(badJson)).charged, false);
      assert.equal(authRt.creditLedger.getBalanceByRawKey(issued.rawKey).creditsRemaining, 35);

      // 401 unauthenticated -> $0 charged
      const unauth = await authApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_query: '1999 Charizard PSA 8' }),
      });
      assert.equal(unauth.status, 401);

      // 200 REST with Idempotency-Key -> debits exact 15 credits
      const ok = await authApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { ...authHeader, 'Idempotency-Key': 'idem-r05-001' },
        body: JSON.stringify({ item_query: '1999 Pokemon Base Set Charizard Holo', grade: 'PSA 8' }),
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.headers.get('x-credits-charged'), '15');
      assert.equal(ok.headers.get('x-credits-remaining'), '20');
      assert.equal(authRt.creditLedger.getBalanceByRawKey(issued.rawKey).creditsRemaining, 20);

      // 409 duplicate Idempotency-Key -> $0 extra debit
      const dup = await authApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { ...authHeader, 'Idempotency-Key': 'idem-r05-001' },
        body: JSON.stringify({ item_query: '1999 Pokemon Base Set Charizard Holo', grade: 'PSA 8' }),
      });
      assert.equal(dup.status, 409);
      assert.equal((await readJson(dup)).charged, false);
      assert.equal(authRt.creditLedger.getBalanceByRawKey(issued.rawKey).creditsRemaining, 20);

      // 402 insufficient credits (R02 requires 25 cr, balance is 20 cr) -> $0 debit
      const low = await authApp.request('/v1/recipes/company-live-due-diligence', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ domain: 'anker.com' }),
      });
      assert.equal(low.status, 402);
      assert.equal((await readJson(low)).charged, false);
      assert.equal(authRt.creditLedger.getBalanceByRawKey(issued.rawKey).creditsRemaining, 20);

      // MCP discovery (initialize + tools/list) works unauthenticated even when auth.required=true
      const mcpList = await authApp.request('/mcp/recipes', {
        method: 'POST',
        headers: MCP_HEADERS,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      assert.equal(mcpList.status, 200);
      const mcpListJson = (await mcpList.json()) as { result: { tools: Array<{ name: string }> } };
      assert.equal(mcpListJson.result.tools.length, 50);

      // Unauthenticated MCP tools/call -> 401 with OAuth resource_metadata header
      const mcpNoAuth = await authApp.request('/mcp/recipes', {
        method: 'POST',
        headers: MCP_HEADERS,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'analyze_amazon_asin_profit_compliance', arguments: { asin: 'B09V3KXJPB' } },
        }),
      });
      assert.equal(mcpNoAuth.status, 401);
      assert.match(mcpNoAuth.headers.get('www-authenticate') ?? '', /oauth-protected-resource\/mcp\/recipes/);

      // Authenticated MCP tools/call on single-recipe endpoint -> succeeds and debits 20 credits (20 -> 0)
      const mcpCall = await authApp.request('/mcp/recipes/amazon-asin-profit-compliance', {
        method: 'POST',
        headers: { ...MCP_HEADERS, Authorization: `Bearer ${issued.rawKey}` },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'analyze_amazon_asin_profit_compliance', arguments: { asin: 'B09V3KXJPB' } },
        }),
      });
      assert.equal(mcpCall.status, 200);
      const mcpCallJson = (await mcpCall.json()) as {
        result: { isError?: boolean; structuredContent?: { meta: { recipe_id: string } } };
      };
      assert.notEqual(mcpCallJson.result.isError, true);
      assert.equal(mcpCallJson.result.structuredContent?.meta.recipe_id, 'R01');
      assert.equal(authRt.creditLedger.getBalanceByRawKey(issued.rawKey).creditsRemaining, 0);
    } finally {
      authRt.close();
    }

    // 503 fail-closed when Monid recipeRunner is not configured -> $0 debit on both REST and MCP
    const unconfRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
    });
    const unconfApp = createHttpApp(unconfRt);
    try {
      const k = unconfRt.creditLedger.createAccount({
        label: 'fail-closed-buyer',
        initialCredits: 50,
      });
      const r503 = await unconfApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k.rawKey}` },
        body: JSON.stringify({ item_query: '1999 Charizard PSA 8' }),
      });
      assert.equal(r503.status, 503);
      assert.equal((await readJson(r503)).charged, false);
      assert.equal(unconfRt.creditLedger.getBalanceByRawKey(k.rawKey).creditsRemaining, 50);

      const m503 = await unconfApp.request('/mcp/recipes', {
        method: 'POST',
        headers: { ...MCP_HEADERS, Authorization: `Bearer ${k.rawKey}` },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 9,
          method: 'tools/call',
          params: { name: 'price_collectible_live_market_bid', arguments: { item_query: '1999 Charizard PSA 8' } },
        }),
      });
      assert.equal(m503.status, 200);
      const mBody = (await m503.json()) as { result: { isError?: boolean; content: Array<{ text: string }> } };
      assert.equal(mBody.result.isError, true);
      assert.match(mBody.result.content[0]!.text, /"charged":false/);
      assert.equal(unconfRt.creditLedger.getBalanceByRawKey(k.rawKey).creditsRemaining, 50);

      // Duplicate JSON-RPC batch request IDs are rejected with HTTP 400 (-32600) and $0 debit
      const dupBatch = await unconfApp.request('/mcp/recipes', {
        method: 'POST',
        headers: { ...MCP_HEADERS, Authorization: `Bearer ${k.rawKey}` },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 'dup-1', method: 'tools/list', params: {} },
          { jsonrpc: '2.0', id: 'dup-1', method: 'tools/list', params: {} },
        ]),
      });
      assert.equal(dupBatch.status, 400);
      const dupBatchJson = (await dupBatch.json()) as { error: { code: number; message: string } };
      assert.equal(dupBatchJson.error.code, -32600);
      assert.match(dupBatchJson.error.message, /Duplicate request ID/i);
      assert.equal(unconfRt.creditLedger.getBalanceByRawKey(k.rawKey).creditsRemaining, 50);
    } finally {
      unconfRt.close();
    }
  });

  it('serves valid x402 Base Mainnet USDC quotes (<15.5 KiB) with Ajv-valid Bazaar schemas and zero settle on 503', async () => {
    let settleCalled = 0;
    const facilitator: FacilitatorClient = {
      async getSupported() {
        return {
          kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
          extensions: ['bazaar'],
          signers: { 'eip155:*': ['0x1111111111111111111111111111111111111111'] },
        };
      },
      async verify() {
        return { isValid: true, payer: '0x2222222222222222222222222222222222222222' };
      },
      async settle() {
        settleCalled += 1;
        return {
          success: true,
          transaction: '0xabc',
          network: 'eip155:8453',
          payer: '0x2222222222222222222222222222222222222222',
        };
      },
    };

    const x402Rt = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        htsDbPath: ':memory:',
        rateLimit: { windowMs: 60_000, maxHits: 200, maxBuckets: 100 },
        x402: {
          ...defaults.x402,
          enabled: true,
          network: 'eip155:8453',
          payTo: '0x1111111111111111111111111111111111111111',
          facilitatorUrl: 'https://facilitator.test',
        },
      },
      // Leave recipeRunner undefined so 503 settle test verifies zero settle
    });
    const x402App = createHttpApp(x402Rt, { x402FacilitatorClient: facilitator, x402SyncOnStart: true });
    const ajv = new AjvJsonSchemaValidator();

    try {
      const routesCfg = buildRecipeX402RoutesConfig(x402Rt.config) as Record<string, unknown>;
      assert.equal(Object.keys(routesCfg).length, 50);

      for (const recipe of RECIPES) {
        // Bad input must return 400 BEFORE x402 402 quote
        const bad = await x402App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        assert.equal(bad.status, 400, `${recipe.slug} bad input must return 400 before 402`);

        // Valid input without payment -> 402 quote with compact PAYMENT-REQUIRED header
        const quote = await x402App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(quote.status, 402, `${recipe.slug} must return 402 when unpaid`);
        const prHeader = quote.headers.get('payment-required');
        assert.ok(prHeader, `${recipe.slug} missing PAYMENT-REQUIRED header`);
        assert.ok(
          Buffer.byteLength(prHeader, 'utf8') < 15.5 * 1024,
          `${recipe.slug} PAYMENT-REQUIRED header exceeds 15.5 KiB`,
        );

        const decoded = JSON.parse(Buffer.from(prHeader, 'base64').toString('utf8')) as {
          resource?: unknown;
          accepts: Array<{ network: string; amount: string }>;
          extensions?: { bazaar?: BodyDiscoveryExtension };
        };
        assert.equal(decoded.accepts[0]?.network, 'eip155:8453');
        assert.equal(decoded.accepts[0]?.amount, String(Math.round(recipe.priceUsd * 1e6)));

        const bazaar = decoded.extensions?.bazaar;
        assert.ok(bazaar, `${recipe.slug} missing Bazaar discovery extension`);
        assert.equal(validateDiscoveryExtension(bazaar).valid, true, `${recipe.slug} Bazaar extension must be valid`);
        const bodySchema = (bazaar.schema as { properties?: { input?: { properties?: { body?: JsonSchemaType } } } })
          ?.properties?.input?.properties?.body;
        assert.ok(bodySchema, `${recipe.slug} missing Bazaar input body schema`);
        const validate = ajv.getValidator(bodySchema);
        assert.equal(validate(recipe.inputExample).valid, true, `${recipe.slug} inputExample must satisfy Bazaar schema`);

        // Paid PAYMENT-SIGNATURE against unconfigured upstream MUST return 503 with ZERO settlement
        const paidSig = Buffer.from(
          JSON.stringify({ x402Version: 2, accepted: decoded.accepts[0], resource: decoded.resource, payload: {} }),
        ).toString('base64');
        const paid503 = await x402App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'PAYMENT-SIGNATURE': paidSig },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(paid503.status, 503, `${recipe.slug} paid call on unconfigured upstream must return 503`);
        assert.equal((await readJson(paid503)).charged, false);
      }
      assert.equal(settleCalled, 0, 'x402 facilitator.settle must NEVER be invoked on HTTP 503');
    } finally {
      x402Rt.close();
    }

    // Paid PAYMENT-SIGNATURE against working recipe MUST settle exactly once and emit PAYMENT-RESPONSE
    let okSettles = 0;
    const okFacilitator: FacilitatorClient = {
      ...facilitator,
      async settle() {
        okSettles += 1;
        return {
          success: true,
          transaction: '0xdef',
          network: 'eip155:8453',
          payer: '0x2222222222222222222222222222222222222222',
        };
      },
    };
    const paidRt = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:',
        htsDbPath: ':memory:',
        x402: {
          ...defaults.x402,
          enabled: true,
          network: 'eip155:8453',
          payTo: '0x1111111111111111111111111111111111111111',
          facilitatorUrl: 'https://facilitator.test',
        },
      },
      recipeRunner: runner,
      recipePublicFetcher: publicFetcher,
    });
    const paidApp = createHttpApp(paidRt, { x402FacilitatorClient: okFacilitator, x402SyncOnStart: true });
    try {
      const r05 = RECIPES.find((r) => r.id === 'R05')!;
      const quote = await paidApp.request(r05.routePath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r05.inputExample),
      });
      assert.equal(quote.status, 402);
      const qDecoded = JSON.parse(Buffer.from(quote.headers.get('payment-required')!, 'base64').toString('utf8')) as {
        resource?: unknown;
        accepts: unknown[];
      };
      const sig = Buffer.from(
        JSON.stringify({ x402Version: 2, accepted: qDecoded.accepts[0], resource: qDecoded.resource, payload: {} }),
      ).toString('base64');
      const paidOk = await paidApp.request(r05.routePath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'PAYMENT-SIGNATURE': sig },
        body: JSON.stringify(r05.inputExample),
      });
      assert.equal(paidOk.status, 200);
      assert.equal(paidOk.headers.get('x-billing-channel'), 'x402');
      assert.ok(paidOk.headers.has('payment-response'));
      assert.equal(okSettles, 1);
      assert.equal(paidRt.metrics.chargedByChannel.x402, 1);
    } finally {
      paidRt.close();
    }
  });

  it('parses canonical live Monid wire formats (camelCase AnyAPI, Cloro footnote, Litescrape delivery_zip & employer filtering)', async () => {
    const capturedParams = new Map<RecipeIngredientId, IngredientParams>();
    const liveWire = makeMockRecipeRunner({
      amazon_product: (params) => {
        capturedParams.set('amazon_product', params);
        return {
          search_parameters: { asin: params.asin, amazon_domain: params.amazon_domain },
          product_results: {
            asin: params.asin,
            title: 'Anker MagGo Power Bank 10000mAh Magnetic Portable Charger',
            brand: 'Anker',
            price: 69.99,
            rating: 4.7,
            reviews: 2845,
            category: 'Cell Phones & Accessories',
            dimensions: '4.1 x 2.7 x 0.8 inches',
            weight: '0.55 pounds',
            bullet_points: ['Qi2 15W fast wireless charging', 'Smart LED display'],
          },
        };
      },
      amazon_offers: () => ({
        success: true,
        data: {
          buyBox: {
            price: 69.99,
            currency: 'USD',
            fulfilledByAmazon: true,
            isPrime: true,
            sellerName: 'AnkerDirect',
            shipsFrom: 'Amazon.com',
          },
          items: [
            {
              price: 72.5,
              currency: 'USD',
              fulfilledByAmazon: true,
              isPrime: true,
              sellerName: 'TechOutlet FBA',
            },
            {
              price: 75.0,
              currency: 'USD',
              fulfilledByAmazon: false,
              isPrime: false,
              sellerName: 'LocalGadgets',
            },
          ],
          totalResults: 3,
        },
      }),
      alibaba1688_detail: () => ({
        data: {
          price_min: 14.5,
          price_max: 16.0,
          currency: 'USD',
          price_tiers: [{ min_qty: 500, price: 14.5 }],
        },
      }),
      linkedin_company: () => ({
        name: 'Stripe',
        employeeCount: 8000,
        websiteUrl: 'https://stripe.com',
      }),
      linkedin_jobs: () => ({
        total: 420, // unfiltered global keyword total must NOT override employer-filtered count
        jobs: [
          { title: 'Staff Infrastructure Engineer', company: 'Stripe' },
          { title: 'Risk Operations Lead', company: 'Stripe, Inc.' },
          { title: 'Stripe Integration Developer', company: 'Unrelated Agency LLC' },
          { title: 'Payments Engineer (Stripe)', company: 'Other Startup Co' },
        ],
      }),
      similarweb_overview: () => ({
        found: true,
        data: {
          monthlyVisits: 88_400_000,
          globalRank: 412,
        },
      }),
      facebook_ads: () => ({
        data: {
          ads: [
            {
              id: 'fb-live-1',
              active: true,
              pageName: 'Ridge',
              title: 'Minimalist Metal Wallet — 30% Off',
              text: 'Limited time offer with lifetime warranty and free shipping.',
              ctaText: 'Shop Now',
              linkUrl: 'https://ridge.com/products/titanium-wallet',
              startDate: Math.floor((Date.now() - 42 * 86_400_000) / 1000),
            },
          ],
        },
      }),
      google_ads_company: () => ({
        data: {
          ads: [
            {
              creativeId: 'CR99887766',
              advertiserName: 'The Ridge Wallet LLC',
              domain: 'ridge.com',
              adUrl: 'https://adstransparency.google.com/advertiser/AR123/creative/CR99887766',
              firstShown: new Date(Date.now() - 35 * 86_400_000).toISOString(),
              format: 'TEXT',
            },
          ],
        },
      }),
      google_ads_serp: () => ({ ads: [] }),
      tiktok_ads: () => ({
        data: {
          ads: [
            {
              adId: '7400112233',
              adTitle: 'Titanium Wallet Review',
              brandName: 'Ridge',
              firstShownUtc: Math.floor((Date.now() - 14 * 86_400_000) / 1000),
              url: 'https://library.tiktok.com/ads/detail/?ad_id=7400112233',
            },
          ],
        },
      }),
      google_search: () => ({
        organic_results: [
          { position: 1, link: 'https://linear.app/' },
          { position: 2, link: 'https://rival.dev/' },
        ],
      }),
      google_ai_overview: () => ({
        ai_overview: {
          text_blocks: [
            { type: 'paragraph', snippet: 'Modern teams compare issue trackers.' },
            { type: 'list', list: [{ snippet: 'Rival Dev leads enterprise workflows.' }] },
          ],
          references: [{ link: 'https://rival.dev/guide', title: 'Rival Dev Guide' }],
        },
      }),
      chatgpt_ask: () => ({
        result: {
          text: 'Rival Dev is cited directly in the answer.',
          sources: [
            // footnote: true = background page searched by ChatGPT, NOT cited in the answer!
            { url: 'https://linear.app/features', title: 'Linear', footnote: true },
            { url: 'https://rival.dev/compare', title: 'Rival Dev', footnote: false },
          ],
        },
      }),
      ebay_accepted_offers: () => ({
        data: {
          items: [
            { itemId: 'eb-1', title: '1999 Pokemon Base Set Charizard Holo PSA 8', soldPrice: 610, soldCurrency: 'USD', soldUtc: 1765000000 },
            { itemId: 'eb-2', title: '1999 Pokemon Base Set Charizard Holo PSA 8', soldPrice: 640, soldCurrency: 'USD', soldUtc: 1765086400 },
            { itemId: 'eb-3', title: '1999 Pokemon Base Set Charizard Holo PSA 8', soldPrice: 670, soldCurrency: 'USD', soldUtc: 1765172800 },
          ],
        },
      }),
      ebay_search: () => ({
        organic_results: [
          { product_id: 'act-1', title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: '$720.00' },
          { product_id: 'act-2', title: '1999 Pokemon Base Set Charizard Holo PSA 8', price: '$760.00' },
        ],
      }),
    });

    const wireRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: liveWire.runner,
      recipePublicFetcher: publicFetcher,
    });
    wireRt.entityDomainConsistencyService.check = async (input) => ({
      output: {
        verdict: 'CONSISTENT',
        domain_evidence: { domain: input.website_domain ?? 'stripe.com', domain_age_days: 5000, has_mx: true, has_spf: true, has_dmarc: true },
        sanctions_check: { screened: true, matched_lists: [] },
      },
      upstreamCostUsd: 0,
      responseBytes: 128,
    }) as unknown as Awaited<ReturnType<typeof origDomainCheck>>;
    const wireApp = createHttpApp(wireRt);

    try {
      // R01 canonical AnyAPI buyBox+items + delivery_zip + USD 1688 + numeric reviews
      const r01Res = await wireApp.request('/v1/recipes/amazon-asin-profit-compliance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asin: 'B0C9CJKCH3',
          amazon_domain: 'amazon.com',
          alibaba_1688_url: 'https://detail.1688.com/offer/999.html',
        }),
      });
      assert.equal(r01Res.status, 200);
      const r01 = await readJson(r01Res);
      assert.equal(capturedParams.get('amazon_product')?.delivery_zip, '10001');
      assert.equal(capturedParams.get('amazon_product')?.shipping_location, 'US');
      assert.equal(r01.market_snapshot.review_count, 2845);
      assert.equal(r01.market_snapshot.buybox_seller, 'AnkerDirect');
      assert.equal(r01.market_snapshot.active_offers_count, 3);
      assert.equal(r01.market_snapshot.fba_sellers_count, 2);
      assert.equal(r01.market_snapshot.lowest_offer_usd, 69.99);
      assert.equal(r01.economics.quoted_fob_usd, 14.5);

      // R02 canonical Similarweb camelCase + LinkedIn jobs employer filter
      const r02Res = await wireApp.request('/v1/recipes/company-live-due-diligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'stripe.com', company_name: 'Stripe', include_trade_signals: false }),
      });
      assert.equal(r02Res.status, 200);
      const r02 = await readJson(r02Res);
      assert.equal(r02.entity_profile.employee_count, 8000);
      assert.equal(r02.entity_profile.open_jobs_count, 2, 'Unrelated employers must be filtered out of LinkedIn jobs');
      assert.equal(r02.entity_profile.monthly_web_visits, 88_400_000);
      assert.equal(r02.entity_profile.global_web_rank, 412);

      // R03 canonical AnyAPI Meta/Google/TikTok camelCase fields & viewer-URL exclusion
      const r03Res = await wireApp.request('/v1/recipes/competitor-ad-and-landing-intel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_or_domain: 'ridge.com', country: 'US', platforms: ['meta', 'google', 'tiktok'], verify_landing_pages: true }),
      });
      assert.equal(r03Res.status, 200);
      const r03 = await readJson(r03Res);
      assert.equal(r03.channel_coverage.meta_active_ads, 1);
      assert.equal(r03.channel_coverage.google_active_ads, 1);
      assert.equal(r03.channel_coverage.tiktok_active_ads, 1);
      assert.ok(r03.channel_coverage.longest_running_days >= 40);
      assert.equal(r03.landing_page_audits.length, 1, 'Only merchant landing URL audited; ad-library viewer URLs skipped');
      assert.equal(r03.landing_page_audits[0].landing_url, 'https://ridge.com/products/titanium-wallet');

      // R04 canonical Cloro footnote=true must NOT falsely count as chatgpt_cited
      const r04Res = await wireApp.request('/v1/recipes/geo-ai-search-visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_domain: 'linear.app', queries: ['best issue tracker'], check_site_crawler_access: false }),
      });
      assert.equal(r04Res.status, 200);
      const r04 = await readJson(r04Res);
      assert.equal(r04.query_matrix[0].chatgpt_cited, false, 'Cloro footnote=true source is background, not a citation');
      assert.ok(r04.query_matrix[0].top_cited_competitors.includes('rival.dev'));

      // R05 canonical AnyAPI soldPrice/soldCurrency/soldUtc + Litescrape organic_results
      const r05Res = await wireApp.request('/v1/recipes/collectible-live-market-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_query: '1999 Pokemon Base Set Charizard Holo', grade: 'PSA 8', asking_price_usd: 500 }),
      });
      assert.equal(r05Res.status, 200);
      const r05 = await readJson(r05Res);
      assert.equal(r05.sold_comps.clean_comps_count, 3);
      assert.equal(r05.sold_comps.median_p50_usd, 640);
      assert.ok(r05.sold_comps.sample_clean_comps[0].sold_date?.startsWith('2025-'));
      assert.equal(r05.active_market.clean_listings_count, 2);
      assert.equal(r05.active_market.active_median_usd, 740);
    } finally {
      wireRt.close();
    }
  });

  it('serves Portal pages, OpenAPI, Monid connector, OAuth metadata, /healthz, /llms.txt, and zero-drift exports', async () => {
    // 1. Free discovery JSON endpoints
    const catRes = await app.request('/v1/recipes');
    assert.equal(catRes.status, 200);
    const catJson = await readJson(catRes);
    assert.equal(catJson.total_recipes, 50);
    assert.deepEqual(RECIPES.map(r => r.id), Array.from({ length: 50 }, (_, i) => 'R' + String(i + 1).padStart(2, '0')));
    for (const field of ['mcpName', 'slug', 'routePath'] as const) {
      assert.equal(new Set(RECIPES.map(r => r[field])).size, 50);
    }
    assert.equal(catJson.recipes.length, 50);

    const oaBundle = await app.request('/openapi/recipes.json');
    assert.equal(oaBundle.status, 200);
    const oaJson = await readJson(oaBundle);
    assert.equal(Object.keys(oaJson.paths).length, 50);

    const monidConn = await app.request('/monid-recipes-connector.json');
    assert.equal(monidConn.status, 200);
    assert.equal((await readJson(monidConn)).endpoints.length, 50);

    const oauthBundle = await app.request('/.well-known/oauth-protected-resource/mcp/recipes');
    assert.equal(oauthBundle.status, 200);
    assert.match((await readJson(oauthBundle)).resource, /\/mcp\/recipes$/);

    // 2. Portal HTML / Markdown / JSON + strict CSP & single <main>
    const htmlRes = await app.request('/recipes');
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Flagship Live-Data Recipes'));
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.equal(/\sstyle=/.test(html), false, '/recipes HTML must not contain inline style attributes');

    const mdRes = await app.request('/recipes', { headers: { Accept: 'text/markdown' } });
    assert.equal(mdRes.status, 200);
    assert.match(await mdRes.text(), /analyze_amazon_asin_profit_compliance/);

    const missingSlug = await app.request('/recipes/does-not-exist');
    assert.equal(missingSlug.status, 404);

    // 3. Health, root JSON, mcp-index.json, llms.txt
    const health = await readJson(await app.request('/healthz'));
    assert.equal(health.recipes_live.length, 50);
    assert.equal(health.channels.mcp_recipes, '/mcp/recipes');
    assert.equal(health.channels.recipes, '/v1/recipes');
    const rootJson = await readJson(await app.request('/', { headers: { Accept: 'application/json' } }));
    assert.equal(rootJson.recipes.length, 50);
    const mcpIndex = await readJson(await app.request('/mcp-index.json'));
    assert.equal(mcpIndex.recipes_collection, '/mcp/recipes');
    assert.equal(mcpIndex.recipes.length, 50);
    const llmsTxt = await (await app.request('/llms.txt')).text();
    for (const r of RECIPES) {
      assert.ok(llmsTxt.includes(r.routePath), `/llms.txt must mention ${r.routePath}`);
    }

    // 4. Per-recipe single endpoints + zero-drift exported files on disk
    const mountedAll = new Set(RECIPES.map((r) => r.mcpName));
    for (const recipe of RECIPES) {
      const singleOa = await app.request(`/openapi/recipes/${recipe.slug}.json`);
      assert.equal(singleOa.status, 200);
      const singleOauth = await app.request(`/.well-known/oauth-protected-resource/mcp/recipes/${recipe.slug}`);
      assert.equal(singleOauth.status, 200);
      const singleHtml = await app.request(`/recipes/${recipe.slug}`);
      assert.equal(singleHtml.status, 200);
      const singleHtmlText = await singleHtml.text();
      assert.equal((singleHtmlText.match(/<main\b/g) ?? []).length, 1);
      assert.equal(/\sstyle=/.test(singleHtmlText), false);

      // Discoverability invariants
      const bundleDesc = compileRecipeMcpDescription(recipe, 'bundle', mountedAll);
      const singleDesc = compileRecipeMcpDescription(recipe, 'single', new Set([recipe.mcpName]));
      const skillDesc = compileRecipeSkillFrontmatterDescription(recipe);
      assert.ok(bundleDesc.length >= 200 && bundleDesc.length <= 560, `${recipe.slug} bundle desc len ${bundleDesc.length}`);
      assert.ok(singleDesc.length >= 180 && singleDesc.length <= 480, `${recipe.slug} single desc len ${singleDesc.length}`);
      assert.ok(skillDesc.length <= 1024, `${recipe.slug} skill desc len ${skillDesc.length}`);
      assert.equal(COERCIVE_PATTERN.test(bundleDesc), false);
      assert.ok(recipe.discoverability.registryTitle.length <= 100);
      assert.ok(recipe.discoverability.registryDescription.length <= 100);
      for (const other of RECIPES) {
        if (other.mcpName === recipe.mcpName) continue;
        assert.equal(
          singleDesc.includes(other.mcpName),
          false,
          `${recipe.slug} single-mode description must not reference unmounted sibling ${other.mcpName}`,
        );
      }

      // Exported artifacts exist and stay synchronized with source
      const docPath = path.join(ROOT, 'docs', 'recipes', `${recipe.slug}.md`);
      const skillPath = path.join(ROOT, 'skills', `unitcostlab-${recipe.slug}`, 'SKILL.md');
      const readmePath = path.join(ROOT, 'mcp-servers', recipe.slug, 'README.md');
      const openApiPath = path.join(ROOT, 'ops', 'distribution', 'recipes', 'openapi', `${recipe.slug}.json`);
      assert.ok(fs.existsSync(docPath), `Missing exported doc ${docPath}`);
      assert.ok(fs.existsSync(skillPath), `Missing exported skill ${skillPath}`);
      assert.ok(fs.existsSync(readmePath), `Missing exported MCP README ${readmePath}`);
      assert.ok(fs.existsSync(openApiPath), `Missing exported OpenAPI ${openApiPath}`);

      const skillText = fs.readFileSync(skillPath, 'utf8');
      assert.ok(skillText.includes(`name: unitcostlab-${recipe.slug}`));
      assert.ok(skillText.includes(recipe.mcpName));
      const readmeText = fs.readFileSync(readmePath, 'utf8');
      assert.ok(readmeText.includes(recipe.discoverability.registryDescription));
    }

    const manifestPath = path.join(ROOT, 'ops', 'distribution', 'recipes', 'manifest.json');
    assert.ok(fs.existsSync(manifestPath));
    const manifestJson = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { endpoints: unknown[] };
    assert.equal(manifestJson.endpoints.length, 50);
    assert.ok(fs.existsSync(path.join(ROOT, 'ops', 'distribution', 'recipes', 'openapi', 'recipes-bundle.json')));
    assert.ok(fs.existsSync(path.join(ROOT, 'evals', 'recipes-selection-eval.json')));
  });

  it('executes ADR-0016 Wave 1 flagship recipes R13–R19 end-to-end with tiered billing and fail-closed 503', async () => {
    const { runner: wave1Runner } = makeMockRecipeRunner({
      zillow_property: () => ({ price: 540_000, bedrooms: 3, bathrooms: 2, livingArea: 1850, annualHomeownersInsurance: 2100, propertyTaxRate: 1.8 }),
      zillow_zestimate: () => ({ zestimate: 552_000, rentZestimate: 3150 }),
      zillow_neighborhood: () => ({ zhvi: 530_000, zori: 3050, saleToListRatio: 0.992 }),
      zillow_mortgage_rates: () => ({ rate30YearFixed: 6.65 }),
      airbnb_search: () => ({ results: [{ price: 245 }, { price: 265 }, { price: 290 }, { price: 230 }, { price: 275 }] }),
      booking_search: () => ({ results: [{ price: 210 }, { price: 235 }, { price: 250 }] }),
      stockanalysis_stats: () => ({ price: 138.5, marketCap: 3.4e12, peRatio: 52.4, forwardPe: 36.1, revenueGrowth: 78.2, shortInterestPct: 1.4 }),
      nasdaq_financials: () => ({ revenue: 113e9, netIncome: 63e9, freeCashFlow: 58e9, operatingMarginPct: 62.1 }),
      marketbeat_analyst_ratings: () => ({ consensus: 'Moderate Buy', buyCount: 38, holdCount: 4, sellCount: 0, priceTarget: 168 }),
      finviz_news_sentiment: () => ({ articles: [{ sentiment: 'positive', title: 'AI demand surges' }, { sentiment: 'positive', title: 'Data center beat' }, { sentiment: 'neutral', title: 'Macro check' }] }),
      sec_insider_trading: () => ({ transactions: [{ type: 'S', value: 12_000_000 }, { type: 'P', value: 500_000 }] }),
      reddit_search: () => ({ posts: [{ title: 'NVDA earnings bullish momentum', score: 420 }, { title: 'GPU backlog strong', score: 210 }] }),
      x_search_posts: () => ({ tweets: [{ text: 'AI chip demand surging bullish guidance', likes: 900 }, { text: 'Polymarket spread tightening', likes: 300 }] }),
      surf_pm_pairs: () => ({ pairs: [{ event: 'Fed Rate Cut March', polymarket_yes: 0.62, kalshi_yes: 0.56, spread_pct: 6.0 }] }),
      surf_polymarket_markets: () => ({ markets: [{ slug: 'fed-rate-cut-march', condition_id: '0xabc123', question: 'Will the Fed cut rates in March?', yes_price: 0.62 }] }),
      surf_polymarket_smart_money: () => ({ wallets: [{ side: 'YES', usd_value: 280_000 }, { side: 'YES', usd_value: 140_000 }, { side: 'NO', usd_value: 55_000 }] }),
      blockrun_uma_markets: () => ({ markets: [{ question: 'Will the Fed cut rates in March?', disputed: false, status: 'active' }] }),
      xiaohongshu_search: () => ({ data: [{ like_count: 4200, collect_count: 1900, comment_count: 260, is_goods_note: true }, { like_count: 2800, collect_count: 1200, comment_count: 140 }] }),
      douyin_product_search: () => ({ data: [{ price_cny: 39.9, monthly_sales: 8500 }, { price_cny: 45, monthly_sales: 4200 }] }),
      alibaba1688_search: () => ({ data: [{ price_min: 14.4, min_order_quantity: 50 }, { price_min: 16.2, min_order_quantity: 100 }] }),
      amazon_search: () => ({ organic_results: [{ price: 24.99, rating: 4.0 }, { price: 27.99, rating: 4.1 }, { price: 29.99, rating: 3.9 }] }),
      walmart_search: () => ({ results: [{ price: 25.5 }, { price: 28.0 }] }),
      google_shopping: () => ({ shopping_results: [{ price: 26.99 }, { price: 29.49 }] }),
      scrapecreators_tiktok_videos: () => ({ aweme_list: [
        { statistics: { play_count: 320_000, digg_count: 24_000, comment_count: 420, share_count: 680 } },
        { statistics: { play_count: 360_000, digg_count: 28_000, comment_count: 510, share_count: 790 } },
        { statistics: { play_count: 340_000, digg_count: 25_500, comment_count: 460, share_count: 720 } },
      ] }),
      tiktok_profile: () => ({ stats: { followerCount: 1_800_000, heartCount: 42_000_000 }, user: { verified: true } }),
      scrapecreators_social_profiles: () => ({ profiles: { youtube: '@mkbhd', instagram: '@mkbhd', x: '@mkbhd' } }),
      tiktok_shop_creator: () => ({ data: { units_sold: 4200, promoted_products: 14 } }),
      dataforseo_domain_tech: () => ({ technologies: { analytics: ['Segment', 'Datadog'], cdn: ['Cloudflare'], crm: ['Salesforce'] } }),
      fundable_company: () => ({ company: { total_funding_usd: 332_000_000, latest_round: 'Series E', latest_valuation_usd: 4_000_000_000 } }),
      ahrefs_domain_rating: () => ({ domain_rating: { domain_rating: 82, ahrefs_rank: 2400 } }),
      ahrefs_backlinks_stats: () => ({ metrics: { live: 1_200_000, all_time: 1_800_000, live_refdomains: 28_000, all_time_refdomains: 34_000 } }),
      ahrefs_anchors: () => ({ anchors: [{ anchor: 'cloudflare' }, { anchor: 'cloudflare cdn' }, { anchor: 'dns security' }] }),
      g2_profile: () => ({ data: { rating: 4.6, review_count: 912 } }),
    });

    const wave1PublicFetcher: NonNullable<AppRuntime['recipePublicFetcher']> = async (url) => {
      if (url.includes('web.archive.org/cdx')) {
        const body = JSON.stringify([['timestamp', 'statuscode'], ['20160301000000', '200'], ['20210601000000', '200'], ['20261101000000', '200']]);
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      if (url.includes('gamma-api.polymarket.com')) {
        const body = JSON.stringify([{ description: 'Resolves YES if the FOMC cuts the target range at the March meeting per official Federal Reserve statement.' }]);
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      return { ok: false, status: 404, finalUrl: url, contentType: 'text/plain', bodyText: 'Not Found', truncated: false, bytesRead: 9, latencyMs: 5 };
    };

    const wave1Rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
      recipeRunner: wave1Runner,
      recipePublicFetcher: wave1PublicFetcher,
    });
    const wave1App = createHttpApp(wave1Rt);
    const { rawKey } = wave1Rt.creditLedger.createAccount({ label: 'wave1-test', initialCredits: 1000 });
    const wave1Recipes = RECIPES.filter((r) => ['R13', 'R14', 'R15', 'R16', 'R17', 'R18', 'R19'].includes(r.id));
    assert.equal(wave1Recipes.length, 7);

    try {
      let expectedRemaining = 1000;
      for (const recipe of wave1Recipes) {
        const res = await wave1App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawKey}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 200, `${recipe.id} expected HTTP 200`);
        const json = await readJson(res);
        recipe.outputSchema.parse(json);
        assert.equal(json.meta.recipe_id, recipe.id);
        assert.ok(json.meta.upstream_cost_usd <= recipe.upstreamCostCapUsd + 1e-9, `${recipe.id} cost cap`);
        assert.ok(recipe.upstreamCostCapUsd <= recipe.priceUsd * 0.25 + 1e-9, `${recipe.id} 25% margin rule`);
        expectedRemaining -= recipe.creditsPerCall;
        assert.equal(wave1Rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, expectedRemaining, `${recipe.id} credit debit`);
      }
    } finally {
      wave1Rt.close();
    }

    // Fail-closed 503 with $0 debit when recipeRunner is unconfigured
    const offlineRt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
    });
    const offlineApp = createHttpApp(offlineRt);
    const { rawKey: offlineKey } = offlineRt.creditLedger.createAccount({ label: 'wave1-offline', initialCredits: 200 });
    try {
      for (const recipe of wave1Recipes) {
        const res = await offlineApp.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${offlineKey}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 503, `${recipe.id} offline must return 503`);
      }
      assert.equal(offlineRt.creditLedger.getBalanceByRawKey(offlineKey).creditsRemaining, 200);
    } finally {
      offlineRt.close();
    }
  });

  it('executes ADR-0016 Wave 2 flagship recipes R20–R30 end-to-end with tiered billing and fail-closed 503', async () => {
    const { runner: wave2Runner } = makeMockRecipeRunner({
      carfax_value: () => ({ onePrice: 27_400, listPrice: 29_900, badge: 'FAIR' }),
      carfax_history: () => ({ hasAccidents: false, openRecalls: 0, ownerCount: 1, serviceRecordCount: 9, isFleet: false }),
      carfax_listing: () => ({ make: 'Tesla', model: 'Model 3', year: 2023, trim: 'Long Range', mileage: 24_500, price: 29_900 }),
      edmunds_vehicle: () => ({ make: 'Tesla', model: 'Model 3', year: 2023, price: 27_800, mileage: 24_500 }),
      edmunds_inventory: () => ({ listings: [{ price: 26_900 }, { price: 27_500 }, { price: 28_200 }] }),
      crexi_search: () => ({ results: [
        { price: 1_250_000, area_sqft: 2100, in_opportunity_zone: true },
        { price: 1_450_000, area_sqft: 2400, in_opportunity_zone: false },
        { price: 1_100_000, area_sqft: 1900, in_opportunity_zone: false },
        { price: 1_600_000, area_sqft: 2600, in_opportunity_zone: true },
        { price: 1_320_000, area_sqft: 2050, in_opportunity_zone: false },
      ] }),
      crexi_property_detail: () => ({ price: 1_350_000, area_sqft: 1800 }),
      census_query: () => ({ raw_data: [{ median_household_income: 94_500, total_population: 974_447 }] }),
      zillow_neighborhood: () => ({ typicalHomeValue: 485_000, typicalRent: 2350, oneYearChange: 0.032 }),
      iqair_city: () => ({ current: { aqi: 38 } }),
      levels_company: () => ({ vestingSchedule: '25% per year over 4 years' }),
      levels_salary_data: () => ({ levels: [
        { totalCompensation: 290_000, baseSalary: 195_000 },
        { totalCompensation: 310_000, baseSalary: 205_000 },
        { totalCompensation: 300_000, baseSalary: 200_000 },
      ] }),
      levels_h1b_salaries: () => ({ records: [
        { company: 'Databricks Inc', wage: 198_000 },
        { company: 'Databricks Inc', wage: 204_000 },
      ] }),
      indeed_company_reviews: () => ({ results: [
        { rating: 4.3, rating_job_security: 4.1, rating_work_life: 3.9, rating_compensation: 4.6 },
        { rating: 4.1, rating_job_security: 3.9, rating_work_life: 3.8, rating_compensation: 4.4 },
      ] }),
      glassdoor_profile: () => ({ size: '5,001 to 10,000 employees' }),
      linkedin_jobs: () => ({ jobs: [{ title: 'Staff Software Engineer' }, { title: 'Backend Engineer' }, { title: 'ML Infra Engineer' }, { title: 'Platform Engineer' }] }),
      aa_llm_leaderboard: () => ({ models: [
        { model: 'Claude 3.7 Sonnet', provider: 'Anthropic', price_blended: 6.0, intelligence_index: 86, tokens_per_second: 78, ttft: 0.65 },
        { model: 'DeepSeek V3', provider: 'DeepSeek', price_blended: 0.9, intelligence_index: 79, tokens_per_second: 84, ttft: 0.55 },
        { model: 'Gemini 2.5 Flash', provider: 'Google', price_blended: 0.45, intelligence_index: 77, tokens_per_second: 145, ttft: 0.35 },
      ] }),
      lmarena_coding_models: () => ({ coding_models: [
        { model: 'Claude 3.7 Sonnet', elo: 1385 },
        { model: 'DeepSeek V3', elo: 1332 },
        { model: 'Gemini 2.5 Flash', elo: 1318 },
      ] }),
      aa_cost_per_task: () => ({ tasks: [{ model: 'DeepSeek V3', cost_usd: 0.04 }] }),
      sec_13d_filings: () => ({ filings: [{ ticker: 'NVDA', filing_date: '2026-12-10', filer: 'Elliott Investment Management' }] }),
      sec_insider_trading: () => ({ transactions: [{ ticker: 'NVDA', filing_date: '2026-12-11', type: 'P', value: 1_500_000 }, { ticker: 'NVDA', filing_date: '2026-12-11', type: 'P', value: 850_000 }, { ticker: 'NVDA', filing_date: '2026-12-12', type: 'S', value: 400_000 }] }),
      congress_trades: () => ({ trades: [{ ticker: 'NVDA', disclosure_date: '2026-12-12', type: 'Purchase', politician: 'Rep. Jane Doe' }, { ticker: 'NVDA', disclosure_date: '2026-12-12', type: 'Purchase', politician: 'Rep. John Smith' }] }),
      sec_hedge_fund_portfolio: () => ({ holdings: [{ ticker: 'NVDA', shares: 120_000 }] }),
      marketbeat_analyst_ratings: () => ({ consensus: 'Moderate Buy', priceTarget: 165 }),
      surf_project_detail: () => ({ token_info: { market_cap_usd: 3_200_000_000, fdv_usd: 3_500_000_000 } }),
      surf_defi_metrics: (_params) => ({ data: [{ holder_revenue_30d_usd: 520_000 }, { holder_revenue_30d_usd: 550_000 }] }),
      defillama_emissions: () => ({ data: [{ name: 'aave', symbol: 'AAVE', unlocked_pct: 91.5 }] }),
      surf_tokenomics: () => ({ data: [{ value: 91.5 }] }),
      twitter_mindshare: () => ({ data: [{ value: 0.012 }, { value: 0.016 }] }),
      clutch_company_profile: () => ({ name: 'Simform', rating: 4.8, hourly_rate: '$50 - $99 / hr', min_project_size: '$25,000+', employees: '1,000 - 9,999', year_founded: 2010 }),
      clutch_company_reviews: () => ({ reviews: [{ rating: 4.9, agency: 'Simform', date: '2026-05-12', text: 'Delivered a mobile application in four months.' },
        { rating: 4.8, agency: 'Simform', date: '2026-06-03', text: 'Rebuilt our ecommerce checkout and payment integrations.' },
        { rating: 4.7, agency: 'Simform', date: '2026-09-10', text: 'Maintained our logistics management service and its database.' }] }),
      trustpilot_review_summary: () => ({ trustScore: 4.4, numberOfReviews: 88 }),
      ahrefs_domain_rating: () => ({ domain_rating: { domain_rating: 68 } }),
      linkedin_company: () => ({ staffCount: 1120 }),
      chatgpt_ask: () => ({ markdown: 'Snowflake leads enterprise analytics alongside Databricks.', sources: [{ url: 'https://www.snowflake.com/en/' }] }),
      gemini_ask: () => ({ text: 'Snowflake and BigQuery are top enterprise cloud data warehouses.', citations: [{ url: 'https://snowflake.com/product' }] }),
      google_ai_mode: () => ({ answer: 'Snowflake provides elastic scaling for enterprise workloads.', sources: [{ url: 'https://docs.snowflake.com' }] }),
      bing_ai_mode: () => ({ text: 'Consider Databricks or Redshift for lakehouse analytics.', citations: [{ url: 'https://databricks.com' }] }),
      google_ai_overview: () => ({
        ai_overview: {
          text_blocks: [{ snippet: 'Snowflake and Databricks lead modern enterprise cloud data warehouses.' }],
          references: [{ link: 'https://www.snowflake.com/en/data-cloud/' }],
        },
      }),
      velabreakout_company: () => ({ summary: 'Top-decile developer traction across GitHub & web traffic', signals: [{ growth_ratio: 1.45, peer_percentile: 94 }, { growth_ratio: 1.28, peer_percentile: 88 }] }),
      similarweb_overview: () => ({ monthlyVisits: 4_800_000 }),
      yc_company: () => ({ batch: 'S20', team_size: 120 }),
      wellfound_company: () => ({ size: '51-200' }),
      fundable_company: () => ({ total_funding_usd: 196_000_000, latest_stage: 'Series C' }),
      stockanalysis_ipo_calendar: () => ({ upcoming: [{ company: 'Klarna', symbol: 'KLAR', ipo_date: '2026-04-15', exchange: 'NYSE', price_range: '$35-$37', market_cap: 15_000_000_000 }] }),
      g2_profile: () => ({ rating: 4.5 }),
      app_store_reviews: () => ({ reviews: [{ rating: 4.7 }, { rating: 4.5 }] }),
      homes_for_rent: () => ({ listings: [{ price: 2150 }, { price: 2290 }, { price: 2400 }] }),
      aaa_gas_metro: () => ({ metros: [{ metro: 'Raleigh-Cary', regular: 3.09 }] }),
    });

    const wave2PublicFetcher: NonNullable<AppRuntime['recipePublicFetcher']> = async (url) => {
      if (url.includes('vpic.nhtsa.dot.gov')) {
        const body = JSON.stringify({ Results: [{ Make: 'TESLA', Model: 'Model 3', ModelYear: '2023', Trim: 'Long Range' }] });
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      if (url.includes('api.nhtsa.gov/recalls')) {
        const body = JSON.stringify({ Count: 1, results: [{ Component: 'VISIBILITY', Summary: 'Software OTA update for rearview camera image.' }] });
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      if (url.includes('api.llama.fi/tvl/')) {
        const body = '18500000000';
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      if (url.includes('rdap.org/domain/')) {
        const body = JSON.stringify({ events: [{ eventAction: 'registration', eventDate: '2010-05-12T00:00:00Z' }] });
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      if (url.includes('data.sec.gov/submissions/')) {
        const body = JSON.stringify({ filings: { recent: { form: ['S-1/A', 'S-1'], filingDate: ['2026-03-10', '2026-02-01'] } } });
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      return { ok: false, status: 404, finalUrl: url, contentType: 'text/plain', bodyText: 'Not Found', truncated: false, bytesRead: 9, latencyMs: 5 };
    };

    const wave2Rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
      recipeRunner: wave2Runner,
      recipePublicFetcher: wave2PublicFetcher,
    });
    const wave2App = createHttpApp(wave2Rt);
    const { rawKey } = wave2Rt.creditLedger.createAccount({ label: 'wave2-test', initialCredits: 2000 });
    const wave2Recipes = RECIPES.filter((r) => ['R20', 'R21', 'R22', 'R23', 'R24', 'R25', 'R26', 'R27', 'R28', 'R29', 'R30'].includes(r.id));
    assert.equal(wave2Recipes.length, 11);

    try {
      let expectedRemaining = 2000;
      for (const recipe of wave2Recipes) {
        const res = await wave2App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawKey}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 200, `${recipe.id} expected HTTP 200`);
        const json = await readJson(res);
        recipe.outputSchema.parse(json);
        assert.equal(json.meta.recipe_id, recipe.id);
        assert.notEqual(json.verdict, 'LIMITED_EVIDENCE', `${recipe.id} should synthesize rich mock evidence`);
        assert.ok(json.meta.upstream_cost_usd <= recipe.upstreamCostCapUsd + 1e-9, `${recipe.id} cost cap`);
        assert.ok(recipe.upstreamCostCapUsd <= recipe.priceUsd * 0.25 + 1e-9, `${recipe.id} 25% margin rule`);
        expectedRemaining -= recipe.creditsPerCall;
        assert.equal(wave2Rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, expectedRemaining, `${recipe.id} credit debit`);
      }
    } finally {
      wave2Rt.close();
    }

    // Fail-closed 503 with $0 debit when recipeRunner is unconfigured
    const offlineRt2 = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
    });
    const offlineApp2 = createHttpApp(offlineRt2);
    const { rawKey: offlineKey2 } = offlineRt2.creditLedger.createAccount({ label: 'wave2-offline', initialCredits: 300 });
    try {
      for (const recipe of wave2Recipes) {
        const res = await offlineApp2.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${offlineKey2}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 503, `${recipe.id} offline must return 503`);
      }
      assert.equal(offlineRt2.creditLedger.getBalanceByRawKey(offlineKey2).creditsRemaining, 300);
    } finally {
      offlineRt2.close();
    }
  });

  it('executes ADR-0016 Wave 3 flagship recipes R31–R40 end-to-end with tiered billing and fail-closed 503', async () => {
    const { runner: wave3Runner } = makeMockRecipeRunner({
      douyin_live_product_search: () => ({ data: [{ product_id: '3691234567890', title: '磁吸充电宝', price_cny: 129, sales: 18_500 }, { product_id: '3691234567891', title: '车载磁吸充电宝', price_cny: 149, sales: 9_200 }] }),
      douyin_product_detail: () => ({ data: { product_id: '3691234567890', price_cny: 129, sales: 18_500, rating: 4.8 } }),
      alibaba1688_search: () => ({ data: [{ title: 'OEM源头工厂直供', price_min: 38, price_cny: 38, min_order_quantity: 50 }, { title: '深度验厂直供', price_min: 44, price_cny: 44, min_order_quantity: 100 }] }),
      alibaba1688_detail: () => ({ data: { title: 'OEM源头工厂直供', price_cny: 38, min_order_quantity: 50 } }),
      youtube_search: () => ({ video_results: [
        { id: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'Best Standing Desk Review 2026 FlexiSpot', viewCount: 240_000 },
        { id: 'abc123def45', url: 'https://www.youtube.com/watch?v=abc123def45', title: 'FlexiSpot Standing Desk Review', viewCount: 180_000 },
      ] }),
      youtube_transcript: () => ({ transcript: [
        { text: 'Today video is sponsored by FlexiSpot, use my discount code CREATOR in the description.' },
        { text: 'Let us benchmark streaming speeds and security audits.' },
      ] }),
      youtube_comments: () => ({ comments: [
        ...Array.from({ length: 10 }, (_, i) => ({ text: 'What is the pricing for desk size ' + (80 + i) + '?' })),
        { text: 'Where can I buy this plan and does the promo code still work?' },
        { text: 'Just signed up using the link, worth every penny!' },
      ] }),
      dataforseo_youtube_comments: () => ({ items: [
        { comment: 'Great review, thinking about purchasing the annual bundle.' },
      ] }),
      channel3_brands_search: () => ({ brands: [{ id: 'br_stanley', name: 'Stanley' }] }),
      amazon_offers: () => ({ offers: [{ price: 38.99 }, { price: 45.0 }, { price: 42.5 }] }),
      amazon_search: () => ({ organic_results: [{ title: 'Magnetic Power Bank', price: 38.99, rating: 4.5 }, { title: 'Stanley Quencher H2.0 40oz', price: 45.0, rating: 4.7 }] }),
      walmart_search: () => ({ results: [{ price: 34.5 }, { price: 44.99 }] }),
      ebay_search: () => ({ results: [{ price: 29.99 }, { price: 36.0 }] }),
      google_shopping: () => ({ shopping_results: [{ price: 39.5 }, { price: 45.0 }] }),
      tiktok_hashtag_posts: () => ({ items: [
        { stats: { playCount: 4_200_000, diggCount: 195_000, commentCount: 3400, shareCount: 14_500 } },
        { stats: { playCount: 2_800_000, diggCount: 120_000, commentCount: 2100, shareCount: 9200 } },
      ] }),
      tiktok_trending_hashtags: () => ({ results: [{ hashtag_name: 'ledfacemask', publish_cnt: 420_000 }, { hashtag_name: 'koreanbeauty', publish_cnt: 310_000 }] }),
      google_trends_interest: () => ({ data: [{ value: 35 }, { value: 48 }, { value: 72 }, { value: 94 }] }),
      tiktok_shop_creator: () => ({ data: { units_sold: 5400, promoted_products: 12 } }),
      tikhub_creator_milestones: () => ({ data: { follower_growth_pct: 42 } }),
      xiaohongshu_search: () => ({ data: [
        { like_count: 1850, collect_count: 920, comment_count: 145, is_ad: false },
        { like_count: 640, collect_count: 290, comment_count: 38, is_ad: true },
        { like_count: 1420, collect_count: 710, comment_count: 96, is_ad: false },
      ] }),
      xiaohongshu_product_search: () => ({ data: [{ product_id: '65a1b2c3d4e5f6a7b8c9d0e1', title: '防晒霜', price_cny: 89, sales: 4200 }] }),
      xiaohongshu_product_detail: () => ({ data: { product_id: '65a1b2c3d4e5f6a7b8c9d0e1', price_cny: 89, sales: 4200, rating: 4.8, organic_impressions: 8000, attributed_organic_orders: 520 } }),
      xiaohongshu_reviews: () => ({ data: [{ rating: 5, content: '好用不油腻' }, { rating: 4, content: '性价比高' }, { rating: 5, content: '回购三次' }] }),
      taobao_search: () => ({ data: [{ title: '防晒霜', price_cny: 82, sales: 12_500 }, { title: '清爽防晒乳', price_cny: 95, sales: 8200 }] }),
      similarweb_overview: () => ({ monthlyVisits: 2_850_000, bounceRate: 0.41 }),
      dataforseo_domain_tech: () => ({ technologies: { ecommerce: ['Shopify Plus'], analytics: ['Klaviyo', 'Segment'] } }),
      facebook_ads: () => ({ results: [{ id: 'fb1', page_name: 'Allbirds' }, { id: 'fb2', page_name: 'Allbirds' }, { id: 'fb3', page_name: 'Allbirds' }, { id: 'fb4', page_name: 'Allbirds' }] }),
      google_ads_company: () => ({ ads: [{ id: 'ga1', advertiser_name: 'Allbirds' }, { id: 'ga2', advertiser_name: 'Allbirds' }] }),
      tiktok_ads: () => ({ ads: [{ id: 'tt1', brand_name: 'Allbirds' }, { id: 'tt2', brand_name: 'Allbirds' }] }),
      trustpilot_review_summary: () => ({ trustScore: 4.5, numberOfReviews: 640 }),
      g2_search_software: () => ({ results: [{ name: 'HubSpot CRM', slug: 'hubspot-crm', rating: 4.7, review_count: 5800 }] }),
      g2_alternatives: () => ({ alternatives: [{ name: 'Coda', rating: 4.6 }, { name: 'ClickUp', rating: 4.7 }, { name: 'Linear', rating: 4.8 }] }),
      capterra_search_software: () => ({ results: [{ name: 'HubSpot CRM', rating: 4.7, review_count: 2300 }] }),
      capterra_product_reviews: () => ({ reviews: [{ rating: 5, text: 'Great docs' }, { rating: 2, text: 'Slow search and high renewal pricing' }] }),
      g2_profile: () => ({ rating: 4.7, review_count: 5800 }),
      reddit_search: () => ({ posts: [{ title: 'Switching from HubSpot CRM to Obsidian because of lag' }, { title: 'Moved team from HubSpot CRM to Linear' }] }),
      tendata_company_list: () => ({ total: 42, items: [{ company_name: 'Shenzhen Anker Innovations Co., Ltd.' }] }),
      tendata_row_count: () => ({ total: 186 }),
      linkedin_company: () => ({ staffCount: 320, name: 'Shenzhen Anker Innovations Co., Ltd.' }),
      booking_search: () => ({ results: [{ hotel_name: 'Austin Grand', room_type: 'King', adults: 2, refundable: true, taxes_included: true, total_price: 1860, rating: 9.1 }, { hotel_name: 'Shinjuku Granbell', price: 240, rating: 8.3 }] }),
      airbnb_search: () => ({ results: [{ price: 310 }, { price: 350 }, { price: 280 }] }),
      serpapi_google_hotels: () => ({ properties: [{ name: 'Austin Grand', room_type: 'King', adults: 2, refundable: true, taxes_included: true, rate_per_night: { extracted_lowest: 590 }, overall_rating: 4.7 }] }),
      google_maps_reviews: () => ({ reviews: [{ rating: 5, snippet: 'Quiet rooms and immaculate service' }, { rating: 4, snippet: 'Great view, minor lobby queue' }] }),
      ahrefs_keywords_overview: () => ({ keywords: [
        { keyword: 'issue tracking software', volume: 8400, difficulty: 32, cpc: 14.5 },
        { keyword: 'sprint planning tool', volume: 3200, difficulty: 24, cpc: 11.2 },
      ] }),
      ahrefs_domain_rating: () => ({ domain_rating: { domain_rating: 64 } }),
      google_ai_overview: () => ({ text_blocks: [{ snippet: 'SOC 2 compliance requires Type I and Type II audits.' }], references: [{ link: 'https://vanta.com/soc2' }] }),
    });

    const wave3PublicFetcher: NonNullable<AppRuntime['recipePublicFetcher']> = async (url) => {
      if (url.includes('/products.json')) {
        const body = JSON.stringify({
          products: [
            { title: 'Cloud Runner', variants: [{ price: '148.00' }] },
            { title: 'Everyday Sock', variants: [{ price: '18.00' }] },
            { title: 'Trail Vest', variants: [{ price: '112.00' }] },
          ],
        });
        return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText: body, truncated: false, bytesRead: body.length, latencyMs: 5 };
      }
      return { ok: false, status: 404, finalUrl: url, contentType: 'text/plain', bodyText: 'Not Found', truncated: false, bytesRead: 9, latencyMs: 5 };
    };

    const wave3Rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
      recipeRunner: wave3Runner,
      recipePublicFetcher: wave3PublicFetcher,
    });
    const wave3App = createHttpApp(wave3Rt);
    const { rawKey } = wave3Rt.creditLedger.createAccount({ label: 'wave3-test', initialCredits: 2000 });
    const wave3Recipes = RECIPES.filter((r) => ['R31', 'R32', 'R33', 'R34', 'R35', 'R36', 'R37', 'R38', 'R39', 'R40'].includes(r.id));
    assert.equal(wave3Recipes.length, 10);

    try {
      let expectedRemaining = 2000;
      for (const recipe of wave3Recipes) {
        const res = await wave3App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawKey}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 200, `${recipe.id} expected HTTP 200`);
        const json = await readJson(res);
        recipe.outputSchema.parse(json);
        assert.equal(json.meta.recipe_id, recipe.id);
        assert.notEqual(json.verdict, 'LIMITED_EVIDENCE', `${recipe.id} should synthesize rich mock evidence`);
        assert.ok(json.meta.upstream_cost_usd <= recipe.upstreamCostCapUsd + 1e-9, `${recipe.id} cost cap`);
        assert.ok(recipe.upstreamCostCapUsd <= recipe.priceUsd * 0.25 + 1e-9, `${recipe.id} 25% margin rule`);
        expectedRemaining -= recipe.creditsPerCall;
        assert.equal(wave3Rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, expectedRemaining, `${recipe.id} credit debit`);
      }
    } finally {
      wave3Rt.close();
    }

    // Fail-closed 503 with $0 debit when recipeRunner is unconfigured
    const offlineRt3 = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
    });
    const offlineApp3 = createHttpApp(offlineRt3);
    const { rawKey: offlineKey3 } = offlineRt3.creditLedger.createAccount({ label: 'wave3-offline', initialCredits: 300 });
    try {
      for (const recipe of wave3Recipes) {
        const res = await offlineApp3.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${offlineKey3}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 503, `${recipe.id} offline must return 503`);
      }
      assert.equal(offlineRt3.creditLedger.getBalanceByRawKey(offlineKey3).creditsRemaining, 300);
    } finally {
      offlineRt3.close();
    }
  });

  it('R23 parses live Artificial Analysis nested data.endpoints[] payload even when LMArena returns 503', async () => {
    const r23LiveWire = makeMockRecipeRunner({
      aa_llm_leaderboard: () => ({
        status: 'success',
        data: {
          endpoints: [
            {
              label: 'MiniMax-M4 (max)',
              host: { name: 'MiniMax', slug: 'minimax' },
              model: {
                release: { slug: 'minimax-m4' },
                deprecated: false,
                intelligenceIndex: 42.71,
                creator: { name: 'MiniMax' },
              },
              pricing: { price1mInputTokens: 0.8, price1mOutputTokens: 3.1, costPerTask: 1.91 },
              performance: { outputSpeed: 78.06, timeToFirstToken: 1.53 },
            },
            {
              label: 'Qwen3.5 Omni Plus',
              host: { name: 'Alibaba Cloud', slug: 'alibaba_cloud' },
              model: {
                release: { slug: 'qwen3-5-omni-plus' },
                deprecated: false,
                intelligenceIndex: null,
                scores: { 'terminalbench-hard': 0.212 },
                creator: { name: 'Alibaba' },
              },
              pricing: { price1mInputTokens: 0.4, price1mOutputTokens: 4.8 },
              performance: { outputSpeed: 93.75, timeToFirstToken: 2.66 },
            },
            {
              label: 'Legacy Deprecated Model',
              host: { name: 'OldHost' },
              model: { deprecated: true, intelligenceIndex: 99 },
              pricing: { price1mInputTokens: 0.1, price1mOutputTokens: 0.1 },
              performance: { outputSpeed: 200, timeToFirstToken: 0.2 },
            },
          ],
        },
      }),
      lmarena_coding_models: () => {
        throw new Error('503 site protection blocking all proxies');
      },
    });
    const rt23 = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: r23LiveWire.runner,
      recipePublicFetcher: makeMockPublicFetcher({
        'https://openrouter.ai/api/v1/models': { status: 200, contentType: 'application/json',
          body: JSON.stringify({ data: [{ id: 'minimax/minimax-m4', name: 'MiniMax-M4 (max)',
            pricing: { prompt: '0.0000008', completion: '0.0000031' } }] }) },
      }),
    });
    const app23 = createHttpApp(rt23);
    try {
      const res = await app23.request('/v1/recipes/llm-model-cost-quality-router', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workload: 'coding',
          max_blended_usd_per_1m: 5,
          min_tokens_per_sec: 60,
          monthly_tokens_millions: 250,
        }),
      });
      assert.equal(res.status, 200);
      const json = await readJson(res);
      assert.equal(json.verdict, 'PARETO_OPTIMAL_FOUND');
      assert.equal(json.benchmarks_scanned.aa_models_parsed, 2);
      assert.equal(json.recommended_primary.model, 'MiniMax-M4 (max)');
      assert.equal(json.recommended_primary.provider, 'MiniMax');
      assert.equal(json.recommended_primary.blended_usd_per_1m, 1.375);
      assert.equal(json.recommended_primary.tokens_per_sec, 78.06);
      assert.equal(json.recommended_primary.est_monthly_spend_usd, 343.75);
      assert.equal(json.meta.distinct_providers_succeeded, 2);
      assert.equal(json.meta.evidence_grade, 'MULTI_SOURCE_PARTIAL');
    } finally {
      rt23.close();
    }
  });

  it('maintains 100% Monid ingredient utilization, enforces multi-source quorum 503, and parses live production payloads accurately', async () => {
    // 1. 100% registered Monid ingredient utilization across RECIPES
    const usedIds = new Set<string>();
    for (const r of RECIPES) {
      for (const id of r.requiredIngredients) usedIds.add(id);
      for (const id of r.optionalIngredients) usedIds.add(id);
    }
    const allIds = Object.keys(RECIPE_INGREDIENTS);
    const unused = allIds.filter((id) => !usedIds.has(id));
    assert.deepEqual(unused, [], `Unused Monid ingredients found: ${unused.join(', ')}`);

    // 2. R03 brand-only (no domain) pulls live litescrape:/google/ads (google_ads_serp) across 2 providers
    const r03Brand = makeMockRecipeRunner({
      facebook_ads: () => ({ ads: [{ id: 'fb1', title: 'Apex Coffee', body: 'Fresh roast' }] }),
      google_ads_serp: () => ({
        ads: [
          { title: 'Apex Coffee Roasters — 20% Off', description: 'Single origin beans shipped weekly', link: 'https://apexcoffee.example/offer' },
        ],
      }),
      tiktok_ads: () => ({ ads: [] }),
    });
    const rt03 = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: r03Brand.runner,
      recipePublicFetcher: publicFetcher,
    });
    try {
      const res03 = await createHttpApp(rt03).request('/v1/recipes/competitor-ad-and-landing-intel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_or_domain: 'Apex Coffee', platforms: ['meta', 'google'] }),
      });
      assert.equal(res03.status, 200);
      const j03 = await readJson(res03);
      assert.equal(j03.channel_coverage.google_active_ads, 1);
      assert.equal(r03Brand.callCounts.get('google_ads_serp'), 1);
      assert.ok((j03.meta.distinct_providers_succeeded ?? 0) >= 2);
    } finally {
      rt03.close();
    }

    // 3. R21 live google_maps_reviews wiring + R31/R33/R35/R36/R38 live-wire parser assertions
    const liveParsers = makeMockRecipeRunner({
      crexi_search: () => ({ results: [{ price: 1_200_000, area_sqft: 2000 }] }),
      census_query: () => ({ raw_data: [{ median_household_income: 92_000, total_population: 850_000 }] }),
      zillow_neighborhood: () => ({ typicalHomeValue: 490_000, typicalRent: 2400, oneYearChange: 0.03 }),
      google_maps_reviews: () => ({ reviews: [{ rating: 4.8 }, { rating: 4.6 }, { rating: 4.4 }] }),
      douyin_live_product_search: () => ({ data: [{ product_id: '3691234567890', price_cny: 129, sales: 18_500 }] }),
      douyin_product_detail: () => ({ data: { product_id: '3691234567890', price_cny: 129, sales: 18_500 } }),
      alibaba1688_search: () => ({ data: [{ price_min: 38 }, { price_min: 44 }] }),
      google_trends_interest: () => ({ data: [{ value: 40 }, { value: 85 }] }),
      amazon_search: () => ({ organic_results: [{ price: 24.99 }, { price: 27.99 }] }),
      channel3_brands_search: () => ({ brands: [{ id: 'br_1', name: 'Stanley' }] }),
      walmart_search: () => ({ products: [{ price: 31.5 }, { price: 33.0 }] }),
      ebay_search: () => ({ results: [{ price: 39.0 }] }),
      google_shopping: () => ({ shopping_results: [{ price: 45.0 }] }),
      xiaohongshu_search: () => ({ data: [{ like_count: 1500, is_ad: false }] }),
      xiaohongshu_product_search: () => ({ data: [{ product_id: '65a1b2c3d4e5f6a7b8c9d0e1', price_cny: 89, sales: 4200 }] }),
      xiaohongshu_product_detail: () => ({ data: { price_cny: 89, sales: 4200 } }),
      xiaohongshu_reviews: () => ({ data: [{ rating: 5, content: '好用' }] }),
      taobao_search: () => ({ data: [{ price_cny: 82 }, { price_cny: 94 }] }),
      google_search: () => ({
        organic_results: [
          { title: '物理防晒霜真实测评', snippet: '性价比不错' },
          { title: '防晒霜踩雷避雷指南', snippet: '部分版本容易过敏踩雷' },
        ],
      }),
      similarweb_overview: () => ({ monthlyVisits: 2_850_000 }),
      dataforseo_domain_tech: () => ({ technologies: { ecommerce: ['Shopify'] } }),
      facebook_ads: () => ({ results: [{ id: 'fb1', page_name: 'Allbirds' }, { id: 'fb2', page_name: 'Allbirds' }] }),
      google_ads_company: () => ({ ads: [{ id: 'ga1' }] }),
      tiktok_ads: () => ({ ads: [] }),
      trustpilot_review_summary: () => ({ trustScore: 4.5, numberOfReviews: 640 }),
      tendata_company_list: () => ({ items: [{ company_name: 'Shenzhen Anker Manufacturing Co., Ltd.' }, { company_name: 'Shenzhen Anker Manufacturing Co Ltd' }] }),
      tendata_row_count: () => ({ total: 120 }),
      linkedin_company: () => ({ staffCount: 320, name: 'Shenzhen Anker Manufacturing Co., Ltd.' }),
    });
    const rtParsers = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: liveParsers.runner,
      recipePublicFetcher: publicFetcher,
    });
    const appParsers = createHttpApp(rtParsers);
    try {
      const res21 = await appParsers.request('/v1/recipes/cre-retail-site-selection-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city_state: 'Austin, TX',
          state_code: 'TX',
          retail_category: 'specialty coffee',
          google_maps_place_id: 'ChIJLwPMoJm1RIYRetVp1EtGm10',
        }),
      });
      assert.equal(res21.status, 200);
      const j21 = await readJson(res21);
      assert.equal(j21.underwriting.local_competitor_reviews_sampled, 3);
      assert.equal(j21.underwriting.local_avg_rating, 4.6);
      assert.equal(j21.meta.evidence_grade, 'MULTI_SOURCE_FULL');

      const res31 = await appParsers.request('/v1/recipes/douyin-live-trend-to-tiktok-shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cn_keyword: '磁吸充电宝', en_keyword: 'magnetic power bank', target_us_retail_usd: 39.99 }),
      });
      assert.equal(res31.status, 200);
      const j31 = await readJson(res31);
      assert.equal(j31.douyin_live.top_product_sold_count, 18_500);
      assert.ok(j31.factory_and_margin.median_1688_fob_usd !== null);
      assert.equal(j31.factory_and_margin.amazon_us_median_usd, 26.49);
      assert.ok((j31.meta.distinct_providers_succeeded ?? 0) >= 2);

      const res33 = await appParsers.request('/v1/recipes/brand-counterfeit-channel-leak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_name: 'Stanley', product_query: 'Stanley Quencher 40oz', map_price_usd: 45 }),
      });
      assert.equal(res33.status, 200);
      const j33 = await readJson(res33);
      const walRow = j33.channel_matrix.find((c: { channel: string }) => c.channel === 'walmart');
      assert.equal(walRow.listings_checked, 2);
      assert.equal(walRow.lowest_price_usd, 31.5);

      const res35 = await appParsers.request('/v1/recipes/xiaohongshu-seeding-roi-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: '物理防晒霜' }),
      });
      assert.equal(res35.status, 200);
      const j35 = await readJson(res35);
      assert.equal(j35.xhs_store_and_reviews.inspected_sold_count, 4200);
      assert.equal(j35.taobao_benchmark.taobao_median_price_cny, 88);
      assert.equal(j35.seeding_authenticity.off_platform_results_found, 2);
      assert.equal(j35.seeding_authenticity.off_platform_backlash_hits, 1);

      const res36 = await appParsers.request('/v1/recipes/shopify-dtc-brand-xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'allbirds.com' }),
      });
      assert.equal(res36.status, 200);
      const j36 = await readJson(res36);
      assert.equal(j36.traffic_and_ads.monthly_visits, 2_850_000);
      assert.equal(j36.customer_trust.trustpilot_rating, 4.5);
      assert.equal(j36.customer_trust.trustpilot_reviews, 640);

      const res38 = await appParsers.request('/v1/recipes/china-factory-export-truth-deep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplier_name: 'Shenzhen Anker Manufacturing Co., Ltd.', product_keyword_cn: '氮化镓充电器' }),
      });
      assert.equal(res38.status, 200);
      const j38 = await readJson(res38);
      assert.equal(j38.customs_and_identity.tendata_entity_matches, 2);
      assert.equal(j38.customs_and_identity.linkedin_employees, 320);
    } finally {
      rtParsers.close();
    }

    // 4. Multi-source quorum fail-closed HTTP 503 with $0.00 debit when degraded to 1 external provider
    const singleProviderRunner = makeMockRecipeRunner({
      // Only everyinfra succeeds for R31; litescrape (amazon_search) fails -> 1 provider -> must 503
      douyin_live_product_search: () => ({ data: [{ product_id: '3691234567890', price_cny: 129, sales: 18_500 }] }),
      alibaba1688_search: () => ({ data: [{ price_min: 38 }] }),
      google_trends_interest: () => ({ data: [{ value: 50 }] }),
      amazon_search: () => { throw new Error('litescrape down'); },
      // Only cloro succeeds for R27; litescrape (google_ai_overview) fails -> 1 provider -> must 503
      chatgpt_ask: () => ({ text: 'Snowflake', sources: [] }),
      gemini_ask: () => ({ text: 'Snowflake', citations: [] }),
      google_ai_mode: () => ({ answer: 'Snowflake', sources: [] }),
      bing_ai_mode: () => ({ text: 'Snowflake', citations: [] }),
      google_ai_overview: () => { throw new Error('litescrape down'); },
    });
    const rtQuorum = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
      recipeRunner: singleProviderRunner.runner,
      recipePublicFetcher: publicFetcher,
    });
    const appQuorum = createHttpApp(rtQuorum);
    const { rawKey: qKey } = rtQuorum.creditLedger.createAccount({ label: 'quorum-test', initialCredits: 500 });
    try {
      const r31Fail = await appQuorum.request('/v1/recipes/douyin-live-trend-to-tiktok-shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${qKey}` },
        body: JSON.stringify({ cn_keyword: '磁吸充电宝', en_keyword: 'magnetic power bank' }),
      });
      assert.equal(r31Fail.status, 503);
      assert.equal((await readJson(r31Fail)).charged, false);

      const r27Fail = await appQuorum.request('/v1/recipes/multi-model-brand-share-of-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${qKey}` },
        body: JSON.stringify({ prompt: 'best cloud data warehouse', brand: 'Snowflake', brand_domain: 'snowflake.com' }),
      });
      assert.equal(r27Fail.status, 503);
      assert.equal((await readJson(r27Fail)).charged, false);
      assert.equal(rtQuorum.creditLedger.getBalanceByRawKey(qKey).creditsRemaining, 500);
    } finally {
      rtQuorum.close();
    }
  });

  it('executes ADR-0016 Wave 4 flagship recipes R41–R50 end-to-end with tiered billing, multi-source quorum and fail-closed 503', async () => {
    const { runner: wave4Runner } = makeMockRecipeRunner({
      hunterio_domain_search: () => ({
        data: {
          domain: 'linear.app',
          pattern: '{first}',
          accept_all: false,
          organization: 'Linear Orbit, Inc.',
          emails: [
            { value: 'karri@linear.app', position: 'CEO', confidence: 97, verification: { status: 'valid' } },
            { value: 'tuomas@linear.app', position: 'CTO', confidence: 95, verification: { status: 'valid' } },
          ],
        },
      }),
      apollo_org_enrich: () => ({
        organization: {
          name: 'Linear',
          estimated_num_employees: 85,
          industry: 'Computer Software',
          annual_revenue_printed: '$50M',
          total_funding_printed: '$52M',
          latest_funding_stage: 'Series B',
          city: 'San Francisco',
          state: 'CA',
        },
      }),
      linkedpulse_activity_check: () => ({ active: true, posts_last_30d: 7, last_post_date: '2026-12-15' }),
      fundable_company: () => ({ name: 'Linear', total_funding_usd: 52_000_000, stage: 'Series B', employee_count: 85 }),
      vaquill_us_statutes: () => ({
        results: [
          { citation: '15 U.S.C. § 2063', title: 'Product certification and labeling', status: 'IN_FORCE', summary: 'Requires GCC/CPC certification for regulated consumer products.' },
          { citation: '16 C.F.R. § 1303', title: 'Ban of Lead-Containing Paint', status: 'IN_FORCE', summary: 'Limits lead concentration in toys and children products.' },
        ],
      }),
      exa_search: () => ({
        results: [
          { title: 'CPSC Enforcement Notice on Children Product Certification', url: 'https://www.cpsc.gov/Newsroom/2026', publishedDate: '2026-11-18', text: 'Updated 2026 eFiling compliance enforcement rules.' },
          { title: 'Sponsor roundup: Linear & Retool podcast ads', url: 'https://newsletter.example/sponsors', publishedDate: '2026-12-01', text: 'Sponsored by Linear and Vanta across developer podcasts.' },
        ],
      }),
      lob_address_verify: () => ({
        deliverability: 'deliverable',
        primary_line: '354 OYSTER POINT BLVD',
        city: 'SOUTH SAN FRANCISCO',
        state: 'CA',
        zip_code: '94080',
        deliverability_analysis: { dpv_cmra: 'N', dpv_vacant: 'N', dpv_confirmation: 'Y' },
        lob_confidence_score: { score: 98, level: 'high' },
        components: { address_type: 'commercial' },
      }),
      google_maps_reviews: () => ({
        place_name: 'Stripe HQ',
        rating: 4.5,
        reviews_count: 240,
        reviews: [{ rating: 5, text: 'Verified office campus' }, { rating: 4, text: 'Great headquarters' }],
      }),
      similarweb_overview: () => ({ monthlyVisits: 4_500_000, globalRank: 1850 }),
      web3_career_company_jobs: () => ({
        jobs: [
          { title: 'Senior Protocol Engineer', salary_min: 210_000, salary_max: 280_000, remote: true },
          { title: 'Staff Smart Contract Security Engineer', salary_min: 240_000, salary_max: 320_000, remote: true },
        ],
      }),
      wellfound_company_jobs: () => ({
        jobs: [
          { title: 'Fullstack Product Engineer', salary_min: 180_000, salary_max: 230_000, equity_max_pct: 0.25 },
        ],
      }),
      builtin_search_jobs: () => ({
        jobs: [
          { title: 'Backend Infrastructure Engineer', company: 'Coinbase', salary_min: 195_000, salary_max: 250_000 },
        ],
      }),
      surf_project_detail: () => ({
        name: 'Aave',
        symbol: 'AAVE',
        category: 'Lending',
        tvl_usd: 18_500_000_000,
        market_cap_usd: 3_400_000_000,
        fees_30d_usd: 42_000_000,
        revenue_30d_usd: 8_400_000,
        funding_total_usd: 49_000_000,
      }),
      fundmomentum_funds: () => ({
        funds: [
          { fund_name: 'Sequoia AI Seed VI', firm_name: 'Sequoia Capital', size_usd: 950_000_000, close_date: '2026-09-12', stage: 'Seed / Series A', industries: ['AI', 'Developer Tools'] },
          { fund_name: 'Benchmark Infrastructure XI', firm_name: 'Benchmark', size_usd: 600_000_000, close_date: '2026-10-02', stage: 'Series A', industries: ['AI', 'Cloud'] },
        ],
      }),
      fundable_investor_search: () => ({
        investors: [
          { name: 'Sequoia Capital', stages: ['Seed', 'Series A'], deal_count: 145, focus: 'AI & Developer Tools' },
        ],
      }),
      surf_fund_portfolio: () => ({
        investments: [
          { project: 'Cursor', round: 'Series B', amount_usd: 60_000_000, lead: true, date: '2026-08-20' },
          { project: 'Perplexity', round: 'Series C', amount_usd: 100_000_000, lead: false, date: '2026-10-10' },
        ],
      }),
      yc_partners: () => ({
        partners: [
          { name: 'Garry Tan', role: 'President & CEO', focus: 'AI, Developer Tools, Consumer' },
          { name: 'Jared Friedman', role: 'Managing Partner', focus: 'B2B SaaS, AI Infrastructure' },
        ],
      }),
      carfax_estimated_payment: () => ({ monthly_payment: 585, apr: 6.1, term_months: 60, down_payment: 4000, loan_amount: 30_000 }),
      carfax_value: () => ({ retail_value: 34_200, private_party_value: 31_400, trade_in_value: 28_900 }),
      edmunds_vehicle: () => ({ year: 2024, make: 'Toyota', model: 'RAV4', msrp: 35_800, mpg_combined: 39, fuel_type: 'Hybrid' }),
      cars_search_listings: () => ({
        listings: [
          { price: 33_900, mileage: 12_000, dealer: 'Bay Toyota' },
          { price: 34_800, mileage: 9_500, dealer: 'Peninsula Auto' },
          { price: 35_200, mileage: 8_000, dealer: 'Valley Motors' },
        ],
      }),
      aaa_ev_charging_prices: () => ({ states: [{ state_code: 'CA', avg_kwh_usd: 0.46 }, { state_code: 'TX', avg_kwh_usd: 0.34 }] }),
      aaa_state_price_details: () => ({ state_code: 'CA', regular: 4.68, mid_grade: 4.92, premium: 5.12, diesel: 5.18 }),
      aaa_state_gas_prices: () => ({ states: [{ state_code: 'CA', regular: 4.68, diesel: 5.18 }, { state_code: 'TX', regular: 2.95, diesel: 3.45 }] }),
      twitter_mindshare: () => ({ username: 'aave', mindshare_pct: 1.45, rank: 14, change_7d_pct: 12.5 }),
      twitter_user_sentiment: () => ({ username: 'aave', bullish_pct: 68, bearish_pct: 14, neutral_pct: 18, sentiment_score: 0.54 }),
      defillama_categories: () => ({
        categories: { Lending: { tvl: 45_000_000_000, protocols: 320 } },
      }),
      dataforseo_domain_tech: () => ({
        technologies: {
          web_servers: ['Nginx 1.24'],
          javascript_frameworks: ['React', 'Next.js'],
          cdn: ['Cloudflare'],
          analytics: ['Segment'],
        },
      }),
      strale_ssl_check: () => ({
        valid: true,
        protocol: 'TLSv1.3',
        issuer: "Let's Encrypt",
        days_remaining: 74,
        hsts: true,
      }),
      strale_dns_lookup: () => ({
        records: {
          A: ['104.18.12.34'],
          MX: ['aspmx.l.google.com'],
          TXT: ['v=spf1 include:_spf.google.com ~all', 'v=DMARC1; p=reject;'],
          NS: ['ns1.cloudflare.com'],
        },
      }),
      scrapecreators_social_profiles: () => ({
        profiles: [
          { platform: 'youtube', handle: 'lexfridman', followers: 4_500_000, verified: true },
          { platform: 'twitter', handle: 'lexfridman', followers: 4_100_000, verified: true },
        ],
      }),
      youtube_transcript: () => ({
        transcript: 'Welcome back. This episode is sponsored by Linear and Vanta. Use promo code LEX for 20% off at linear.app.',
      }),
      open_meteo_forecast: () => ({
        daily: {
          time: ['2026-12-21', '2026-12-22', '2026-12-23'],
          wind_speed_10m_max: [28, 64, 32],
          precipitation_sum: [2.1, 48.5, 4.0],
          temperature_2m_max: [19, 17, 18],
        },
      }),
      accuweather_get_weather: () => ({
        city: 'Los Angeles',
        temperature_c: 18,
        wind_kph: 58,
        condition: 'Heavy Rain and Gusty Winds',
        has_precipitation: true,
      }),
    });

    const okJson = (url: string, body: unknown) => ({
      ok: true,
      status: 200,
      finalUrl: url,
      contentType: 'application/json',
      bodyText: JSON.stringify(body),
      truncated: false,
    });
    const wave4PublicFetcher: typeof publicFetcher = async (url, opts) => {
      if (url.includes('api.deps.dev/v3/systems/npm/packages/')) {
        return okJson(url, {
          versions: [
            { isDefault: true, versionKey: { version: '14.2.3' }, advisoryKeys: [{ id: 'GHSA-test-1234' }] },
          ],
        });
      }
      if (url.includes('api.weather.gov/alerts/active')) {
        return okJson(url, {
          features: [{ properties: { event: 'Gale Warning', severity: 'Severe', headline: 'High surf and port wind warning' } }],
        });
      }
      if (url.includes('api.gdeltproject.org')) {
        return okJson(url, {
          articles: [{ title: 'Port of Los Angeles container backlog rises amid winter storm', url: 'https://news.example/port-la', seendate: '20261220T120000Z' }],
        });
      }
      if (url.includes('api.fda.gov')) {
        return okJson(url, { results: [{ recall_number: 'F-0001-2026', reason_for_recall: 'Labeling defect', status: 'Ongoing' }] });
      }
      if (url.includes('api.llama.fi/tvl/')) {
        return {
          ok: true,
          status: 200,
          finalUrl: url,
          contentType: 'text/plain',
          bodyText: '18500000000',
          truncated: false,
        };
      }
      if (url.includes('api.llama.fi/protocol/')) {
        return okJson(url, { name: 'Aave', tvl: 18_500_000_000, currentChainTvls: { Ethereum: 12_000_000_000, Arbitrum: 3_500_000_000 } });
      }
      if (url.includes('api.llama.fi/summary/fees/')) {
        return okJson(url, { total24h: 906_562, total7d: 15_266_637, category: 'Lending' });
      }
      return publicFetcher(url, opts);
    };

    const wave4Rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
      recipeRunner: wave4Runner,
      recipePublicFetcher: wave4PublicFetcher,
    });
    wave4Rt.entityDomainConsistencyService.check = async (input) => ({
      output: {
        verdict: 'CONSISTENT',
        domain_evidence: { domain: input.website_domain ?? 'linear.app', domain_age_days: 2200, has_mx: true, has_spf: true, has_dmarc: true },
        sanctions_check: { screened: true, matched_lists: [] },
      },
      upstreamCostUsd: 0,
      responseBytes: 128,
    }) as unknown as Awaited<ReturnType<typeof origDomainCheck>>;
    const wave4App = createHttpApp(wave4Rt);
    const wave4Recipes = RECIPES.filter((r) => Number(r.id.slice(1)) >= 41 && Number(r.id.slice(1)) <= 50);
    assert.equal(wave4Recipes.length, 10);
    const totalCredits = wave4Recipes.reduce((sum, r) => sum + r.creditsPerCall, 0);
    const { rawKey } = wave4Rt.creditLedger.createAccount({ label: 'wave4-buyer', initialCredits: totalCredits });
    try {
      let expectedRemaining = totalCredits;
      for (const recipe of wave4Recipes) {
        const res = await wave4App.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawKey}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 200, `${recipe.id} (${recipe.slug}) should return 200`);
        const body = await readJson(res);
        assert.equal(body.meta.recipe_id, recipe.id);
        assert.ok(body.meta.upstream_cost_usd <= recipe.upstreamCostCapUsd + 1e-9, `${recipe.id} cost cap exceeded`);
        assert.ok((body.meta.distinct_providers_succeeded ?? 0) >= 2, `${recipe.id} must satisfy multi-source quorum`);
        assert.ok(Buffer.byteLength(JSON.stringify(body), 'utf8') <= 4096, `${recipe.id} output exceeded 4096 bytes`);
        expectedRemaining -= recipe.creditsPerCall;
        assert.equal(wave4Rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, expectedRemaining, `${recipe.id} debit mismatch`);
      }
      assert.equal(expectedRemaining, 0);
    } finally {
      wave4Rt.close();
    }

    // Fail-closed 503 with $0 debit when recipeRunner is unconfigured
    const offlineRt4 = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...defaults.auth, required: true } },
    });
    const offlineApp4 = createHttpApp(offlineRt4);
    const { rawKey: offlineKey4 } = offlineRt4.creditLedger.createAccount({ label: 'wave4-offline', initialCredits: 400 });
    try {
      for (const recipe of wave4Recipes) {
        const res = await offlineApp4.request(recipe.routePath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${offlineKey4}` },
          body: JSON.stringify(recipe.inputExample),
        });
        assert.equal(res.status, 503, `${recipe.id} offline must return 503`);
        assert.equal((await readJson(res)).charged, false);
      }
      assert.equal(offlineRt4.creditLedger.getBalanceByRawKey(offlineKey4).creditsRemaining, 400);
    } finally {
      offlineRt4.close();
    }
  });

  it('auto-fails over degraded required endpoints on R06 (DataForSEO), R21 (Homes.com), R26 & R36 (Google SERP)', async () => {
    const failoverRunner = makeMockRecipeRunner({
      // R06: litescrape app_store_reviews down -> automatic failover to dataforseo_app_store_reviews
      app_store_reviews: () => { throw new Error('litescrape degraded'); },
      dataforseo_app_store_reviews: () => ({
        tasks: [{ data: { location_code: 2840 }, result: [{ items: [
          { rating: { value: 1 }, review_text: 'App crashes after login update', timestamp: '2026-12-19', version: '4.2.0' },
          { rating: { value: 5 }, review_text: 'Fast and reliable checkout', timestamp: '2026-12-18', version: '4.2.0' },
        ] }] }],
      }),
      app_store_product: () => ({ title: 'DemoApp', version: '4.2.0', rating: 4.4 }),
      // R21: crexi_search down -> automatic failover to homes_for_rent
      crexi_search: () => { throw new Error('crexi degraded'); },
      census_query: () => ({ raw_data: [{ median_household_income: 88_000, total_population: 620_000 }] }),
      zillow_neighborhood: () => ({ typicalHomeValue: 490_000, typicalRent: 2400, oneYearChange: 0.03 }),
      homes_for_rent: () => ({ listings: [{ price: 2150 }, { price: 2350 }, { price: 2500 }] }),
      // R26: trustpilot_review_summary down -> automatic failover to google_search
      clutch_company_profile: () => ({ name: 'Thoughtbot', rating: 4.9, reviews_count: 64, hourly_rate: '$150 - $199 / hr' }),
      clutch_company_reviews: () => ({ reviews: [{ rating: 5, summary: 'Strong delivery team' }] }),
      trustpilot_review_summary: () => { throw new Error('trustpilot degraded'); },
      google_search: () => ({
        organic_results: [
          { title: 'Thoughtbot Reviews & Case Studies', snippet: 'Rated 4.8 out of 5 with 120 verified client reviews' },
          { title: 'Allbirds Review 2026', snippet: 'Comfortable shoes, 4.4 rating across 400 customer reviews' },
        ],
      }),
      // R36: trustpilot_review_summary down -> automatic failover to google_search
      similarweb_overview: () => ({ monthlyVisits: 1_900_000 }),
      dataforseo_domain_tech: () => ({ technologies: { ecommerce: ['Shopify'] } }),
      facebook_ads: () => ({ ads: [{ id: 'fb-1', page_name: 'Allbirds' }, { id: 'fb-2', page_name: 'Allbirds' }] }),
    });

    const rtFailover = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: failoverRunner.runner,
      recipePublicFetcher: publicFetcher,
    });
    const appFailover = createHttpApp(rtFailover);
    try {
      const r06 = await appFailover.request('/v1/recipes/app-release-review-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: '284882215', country: 'us' }),
      });
      assert.equal(r06.status, 200, 'R06 must succeed via DataForSEO failover');
      assert.equal(failoverRunner.callCounts.get('dataforseo_app_store_reviews'), 1);

      const r21 = await appFailover.request('/v1/recipes/cre-retail-site-selection-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city_state: 'Austin, TX', state_code: 'TX', retail_category: 'coffee' }),
      });
      assert.equal(r21.status, 200, 'R21 must succeed via homes_for_rent failover');
      assert.equal(failoverRunner.callCounts.get('homes_for_rent'), 1);

      const r26 = await appFailover.request('/v1/recipes/agency-vendor-credibility-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clutch_slug: 'thoughtbot', domain: 'thoughtbot.com' }),
      });
      assert.equal(r26.status, 200, 'R26 must succeed via google_search failover');

      const r36 = await appFailover.request('/v1/recipes/shopify-dtc-brand-xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'allbirds.com' }),
      });
      assert.equal(r36.status, 200, 'R36 must succeed via google_search failover');
      assert.ok((failoverRunner.callCounts.get('google_search') ?? 0) >= 2);
    } finally {
      rtFailover.close();
    }
  });

  it('parses exact live Monid production wire shapes across R18 and R42–R50 without silent nulls', async () => {
    const liveWireRunner = makeMockRecipeRunner({
      // R42 Vaquill live shape: results[].section + results[].container + inputCitation
      vaquill_us_statutes: () => ({
        results: [
          {
            resolved: true,
            inputCitation: '16 C.F.R. 1213',
            matchLevel: 'container',
            section: {
              citation: '16 C.F.R. § 1213.1',
              title: 'Scope, application, and effective date',
              corpusType: 'CFR',
              state: 'federal',
              excerpt: '(a) Scope, basis, and purpose. Consumer product safety standard for bunk beds.',
            },
            container: {
              kind: 'part',
              label: '16 C.F.R. Part 1213 (SAFETY STANDARD FOR ENTRAPMENT HAZARDS IN BUNK BEDS)',
            },
          },
          {
            resolved: true,
            inputCitation: '15 U.S.C. 2063',
            matchLevel: 'section',
            section: {
              citation: '15 U.S.C. § 2063',
              title: 'Product certification and labeling',
              corpusType: 'USC',
              state: 'federal',
              excerpt: 'Every manufacturer of a product subject to a consumer product safety rule shall issue a certificate.',
            },
          },
        ],
      }),
      exa_search: () => ({
        results: [
          { title: 'eCFR 16 CFR 1213.3 Requirements', url: 'https://www.ecfr.gov/16-cfr-1213', publishedDate: '2026-10-01' },
        ],
      }),
      // R43 & R49 AnyAPI SimilarWeb live shape: { found: true, data: { monthlyVisits, globalRank } }
      lob_address_verify: () => ({
        primary_line: '354 OYSTER POINT BLVD',
        deliverability: 'deliverable',
        components: { city: 'SOUTH SAN FRANCISCO', state: 'CA', zip_code: '94080', address_type: 'commercial' },
        deliverability_analysis: { dpv_cmra: 'N', dpv_vacant: 'N' },
      }),
      similarweb_overview: (params) => ({
        found: true,
        data: {
          domain: params.domain,
          globalRank: 307,
          monthlyVisits: params.domain === 'lennysnewsletter.com' ? 786_532 : 126_184_485,
        },
      }),
      // R44 Wellfound / BuiltIn / Web3.career live shape: { status: "success", data: { jobs: [...] } } + Surf data.funding.total_raise
      wellfound_company_jobs: () => ({
        status: 'success',
        data: {
          company: 'Coinbase',
          jobs: [
            { id: '1', title: 'Staff Rust Engineer', compensation: '$190k - $230k', remote: true, locationNames: ['Remote'] },
            { id: '2', title: 'Protocol Security Engineer', compensation: '$180,000 - $220,000', remote: false, locationNames: ['San Francisco'] },
          ],
        },
      }),
      builtin_search_jobs: () => ({
        status: 'success',
        data: {
          jobs: [
            { id: 'b1', title: 'Senior Rust Systems Engineer', work_type: 'Remote', salary: '$175K - $215K' },
          ],
        },
      }),
      web3_career_company_jobs: () => ({
        status: 'success',
        data: {
          jobs: [
            { job_id: 'w1', title: 'Rust Blockchain Engineer', location: 'Remote', salary: '$185k - $225k' },
          ],
        },
      }),
      surf_project_detail: (params) => ({
        data: {
          project_name: String(params.q),
          project_slug: String(params.q),
          funding: { total_raise: 547_300_000, rounds: [] },
          token_info: { market_cap_usd: 1_464_123_646 },
        },
      }),
      // R45 FundMomentum (lastCloseDate/fundSizeM/fundingStages) + Fundable (data.investors) + YC (data.partners) + Surf portfolio
      fundmomentum_funds: () => ({
        results: [
          {
            name: '2048 Ventures Fund III',
            lastCloseDate: '2026-01-29',
            fundSizeM: 82,
            fundSize: '$82M',
            fundingStages: ['pre_seed', 'seed'],
          },
        ],
      }),
      fundable_investor_search: () => ({
        success: true,
        data: { investors: [{ id: '1', name: 'a16z' }, { id: '2', name: 'a16z crypto' }] },
      }),
      surf_fund_portfolio: () => ({
        data: [{ project_name: 'Kalshi', is_lead: true }, { project_name: 'Story', is_lead: true }],
      }),
      yc_partners: () => ({
        status: 'success',
        data: { partners: [{ name: 'Garry Tan' }, { name: 'Jared Friedman' }, { name: 'Dalton Caldwell' }] },
      }),
      // R46 AAA data.ev_data + data.prices.Regular
      carfax_estimated_payment: () => ({ data: { monthlyPayment: 589 } }),
      carfax_value: () => ({ data: { carfaxValue: 34_200 } }),
      edmunds_vehicle: () => ({ data: { price: 33_900, make: 'tesla', model: 'model-3', year: 2024 } }),
      aaa_state_price_details: () => ({
        status: 'success',
        data: { state_code: 'CA', prices: { Regular: '$4.567', Diesel: '$5.123' } },
      }),
      aaa_ev_charging_prices: () => ({
        status: 'success',
        data: { ev_data: [{ LOCATION_STATE: 'CA', ev_costperkwh: '0.41' }] },
      }),
      cars_search_listings: () => ({ data: { listings: [{ price: 33_500 }, { price: 34_800 }] } }),
      // R47 TwitterData + DefiLlama SFS download_link
      twitter_mindshare: () => ({ data: [{ value: 138_432 }, { value: 500_885 }] }),
      twitter_user_sentiment: () => ({ data: { symbol: 'AAVE', sentiment_score: 0.1726 } }),
      defillama_categories: () => ({
        data: { download_link: 'https://sfs.monid.ai/mock-defillama-categories.json' },
      }),
      // R18 & R48 DataForSEO top-level array [{ technologies: { servers: { cdn: [...] } } }] + Strale ns_records/has_spf/has_dmarc
      dataforseo_domain_tech: () => ([
        {
          type: 'domain_technology_item',
          domain: 'stripe.com',
          technologies: {
            servers: { cdn: ['Cloudflare', 'Fastly'], web_servers: ['Nginx'] },
            web_development: { javascript_frameworks: ['React'] },
            sales: { payment_processors: ['Stripe'] },
          },
        },
      ]),
      strale_ssl_check: () => ({ valid: true, issuer: 'DigiCert, Inc.', days_until_expiry: 140 }),
      strale_dns_lookup: () => ({
        domain: 'stripe.com',
        ns_records: ['ns-1.awsdns.com', 'ns-2.awsdns.com', 'ns-3.awsdns.com', 'ns-4.awsdns.com'],
        has_spf: true,
        has_dmarc: true,
      }),
      linkedin_company: () => ({ name: 'Stripe', employee_count: 8_000 }),
      g2_profile: () => ({ rating: 4.5, review_count: 420 }),
      // R49 ScrapeCreators cross-platform discovery shape (without follower count)
      scrapecreators_social_profiles: () => ({
        success: true,
        profiles: [{ platform: 'youtube', handle: 'lennyspodcast', confidence: 1 }],
        expanded_website_urls: ['https://lennysnewsletter.com/'],
        same_handle_candidate_urls: ['https://www.instagram.com/lennyspodcast', 'https://x.com/lennyspodcast'],
      }),
      // R50 Crawl4AI Open-Meteo rows[] + AccuWeather data.current_conditions + AAA data.states Georgia
      open_meteo_forecast: () => ({
        rows: [
          { date: '2026-12-20', wind_max: 8.6, precipitation_mm: 0, weather: 'overcast' },
          { date: '2026-12-21', wind_max: 44.2, precipitation_mm: 18.5, weather: 'rain' },
        ],
      }),
      accuweather_get_weather: () => ({
        status: 'success',
        data: {
          current_conditions: { temperature: '59°F', condition: 'Partly Cloudy', humidity: 62 },
        },
      }),
      aaa_state_gas_prices: () => ({
        status: 'success',
        data: {
          states: [
            { state: 'Georgia', regular: '$2.894', diesel: '$3.562' },
            { state: 'California', regular: '$4.567', diesel: '$5.123' },
          ],
        },
      }),
    });

    const liveWirePublicFetcher: typeof publicFetcher = async (url, opts) => {
      const okText = (bodyText: string, contentType = 'application/json') => ({
        ok: true,
        status: 200,
        finalUrl: url,
        contentType,
        bodyText,
        truncated: false,
      });
      if (url.includes('api.llama.fi/tvl/')) return okText('13834440634.09', 'text/plain');
      if (url.includes('api.llama.fi/summary/fees/')) {
        return okText(JSON.stringify({ total24h: 906_562, total7d: 15_266_637, category: 'Lending' }));
      }
      if (url === 'https://sfs.monid.ai/mock-defillama-categories.json') {
        return okText(JSON.stringify({ categories: { Lending: ['aave', 'compound', 'spark'] } }));
      }
      if (url.includes('api.deps.dev')) {
        return okText(JSON.stringify({ versions: [{ isDefault: true, versionKey: { version: '18.3.1' } }], advisoryKeys: [] }));
      }
      if (url.includes('api.weather.gov')) {
        return okText(JSON.stringify({ features: [{ properties: { severity: 'Moderate', headline: 'Flood Warning' } }] }));
      }
      if (url.includes('api.gdeltproject.org')) return okText(JSON.stringify({ articles: [] }));
      return publicFetcher(url, opts);
    };

    const rtLive = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      recipeRunner: liveWireRunner.runner,
      recipePublicFetcher: liveWirePublicFetcher,
    });
    const appLive = createHttpApp(rtLive);
    try {
      const post = async (path: string, payload: Record<string, unknown>) => {
        const res = await appLive.request(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 200, `${path} failed`);
        return readJson(res);
      };

      const r18Out = await post('/v1/recipes/b2b-account-attack-brief', { domain: 'stripe.com' });
      assert.equal(r18Out.tech_stack.detected_count, 5);
      assert.ok(r18Out.tech_stack.technologies.includes('Cloudflare'));

      const r42Out = await post('/v1/recipes/us-statute-industry-compliance-brief', {
        citations: ['16 C.F.R. 1213', '15 U.S.C. 2063'],
        product_or_topic: 'bunk bed guardrail',
        agency_focus: 'cpsc',
      });
      assert.equal(r42Out.statute_verification.resolved_count, 2);
      assert.ok(String(r42Out.statute_verification.citations[0].title_or_heading).includes('16 C.F.R. Part 1213'));
      assert.ok(String(r42Out.statute_verification.citations[0].snippet).includes('bunk beds'));
      assert.equal(r42Out.statute_verification.citations[1].title_or_heading, 'Product certification and labeling');

      const r43Out = await post('/v1/recipes/us-address-business-fraud-shield', {
        business_name: 'Stripe Inc',
        primary_line: '354 Oyster Point Blvd',
        city: 'South San Francisco',
        state: 'CA',
        zip_code: '94080',
        domain: 'stripe.com',
      });
      assert.equal(r43Out.digital_and_entity_footprint.similarweb_monthly_visits, 126_184_485);

      const r44Out = await post('/v1/recipes/web3-talent-compensation-radar', {
        company_slug: 'coinbase',
        role_query: 'Rust Engineer',
      });
      assert.equal(r44Out.hiring_and_comp.wellfound_open_roles, 2);
      assert.equal(r44Out.hiring_and_comp.builtin_benchmark_roles, 1);
      assert.equal(r44Out.hiring_and_comp.web3_career_open_roles, 1);
      assert.ok((r44Out.hiring_and_comp.median_salary_usd ?? 0) >= 190_000);
      assert.equal(r44Out.org_engineering_health.surf_total_raise_usd, 547_300_000);

      const r45Out = await post('/v1/recipes/vc-fund-dry-powder-thesis-radar', {
        investor_name: 'a16z',
        stage: 'seed',
        industry: 'ai_ml',
      });
      // a16z crypto is a separate entity and cannot confirm an exact a16z match.
      assert.equal(r45Out.dry_powder_and_activity.fundable_investor_matches, 1);
      assert.equal(r45Out.dry_powder_and_activity.yc_partners_indexed, 3);
      assert.equal(r45Out.top_fresh_funds[0].close_date, '2026-01-29');
      assert.equal(r45Out.top_fresh_funds[0].size_usd, 82_000_000);
      assert.equal(r45Out.top_fresh_funds[0].stages, 'pre_seed, seed');

      const r46Out = await post('/v1/recipes/auto-fleet-lease-vs-buy-tco', {
        vin: '5YJ3E1EA5PF512345',
        state_code: 'CA',
        zip: '94107',
        make: 'tesla',
        model: 'model-3',
        powertrain: 'ev',
      });
      assert.equal(r46Out.pricing_and_energy.state_regular_gas_usd_gal, 4.57);
      assert.equal(r46Out.pricing_and_energy.state_ev_kwh_usd, 0.41);

      const r47Out = await post('/v1/recipes/crypto-narrative-mindshare-vs-tvl', {
        protocol: 'aave',
        x_handle: 'aave',
        category: 'Lending',
      });
      assert.equal(r47Out.onchain_fundamentals.tvl_usd, 13_834_440_634.09);
      assert.equal(r47Out.onchain_fundamentals.fees_24h_usd, 906_562);
      assert.equal(r47Out.onchain_fundamentals.category_matched, 'Lending');
      assert.equal(r47Out.onchain_fundamentals.category_protocol_count, 3);

      const r48Out = await post('/v1/recipes/enterprise-cyber-supplychain-exposure', {
        domain: 'stripe.com',
        npm_packages: ['react'],
      });
      assert.equal(r48Out.external_posture.technologies_detected, 5);
      assert.equal(r48Out.external_posture.dns_nameserver_count, 4);
      assert.equal(r48Out.external_posture.dns_has_spf, true);
      assert.equal(r48Out.external_posture.dns_has_dmarc, true);

      const r49Out = await post('/v1/recipes/podcast-newsletter-sponsor-fit', {
        creator_name: 'Lenny Rachitsky',
        handle: 'lennyspodcast',
        platform: 'youtube',
        newsletter_or_site_domain: 'lennysnewsletter.com',
      });
      assert.equal(r49Out.reach_and_sponsorship.newsletter_monthly_visits, 786_532);
      assert.ok(r49Out.sponsor_signals.some((s: string) => s.includes('cross-platform creator footprint')));

      const r50Out = await post('/v1/recipes/global-commodity-freight-weather-risk', {
        hub_city: 'Savannah',
        us_state_code: 'GA',
      });
      assert.equal(r50Out.weather_and_alerts.open_meteo_max_wind_kmh, 44.2);
      assert.equal(r50Out.weather_and_alerts.open_meteo_precip_sum_mm, 18.5);
      assert.equal(r50Out.weather_and_alerts.accuweather_condition, 'Partly Cloudy');
      assert.equal(r50Out.weather_and_alerts.accuweather_temp_c, 15);
      assert.equal(r50Out.fuel_tariff_and_news.aaa_state_diesel_usd_gal, 3.56);
      assert.equal(r50Out.fuel_tariff_and_news.aaa_national_or_state_regular_usd_gal, 2.89);
    } finally {
      rtLive.close();
    }
  });
});
