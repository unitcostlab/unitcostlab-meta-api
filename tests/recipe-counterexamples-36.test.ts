import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import {
  createRecipeCallScope,
  RECIPE_INGREDIENTS,
  type IngredientParams,
  type RecipeIngredientId,
} from '../src/core/monid-recipes.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

type MockHandler = unknown | ((params: IngredientParams) => unknown);
type MonidMocks = Partial<Record<RecipeIngredientId, MockHandler>>;

interface RunOptions {
  recipeId: string;
  input: Record<string, unknown>;
  monid: MonidMocks;
  publicFetch?: NonNullable<AppRuntime['recipePublicFetcher']>;
  domainCheck?: AppRuntime['entityDomainConsistencyService']['check'];
  expectedStatus?: number;
}

function okResponse(url: string, body: unknown, contentType = 'application/json') {
  const bodyText = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: true,
    status: 200,
    finalUrl: url,
    contentType,
    bodyText,
    truncated: false,
    bytesRead: Buffer.byteLength(bodyText, 'utf8'),
    latencyMs: 3,
  };
}

function failResponse(url: string, status = 503) {
  return {
    ok: false,
    status,
    finalUrl: url,
    contentType: 'text/plain',
    bodyText: 'Unavailable',
    truncated: false,
    bytesRead: 11,
    latencyMs: 3,
  };
}

async function runRecipe(t: TestContext, opts: RunOptions): Promise<Record<string, unknown>> {
  const recipe = RECIPES.find((r) => r.id === opts.recipeId);
  assert.ok(recipe, `Recipe ${opts.recipeId} not found`);

  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:',
      ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      rateLimit: { windowMs: 60_000, maxHits: 1_000, maxBuckets: 1_000 },
    },
    recipePublicFetcher:
      opts.publicFetch ??
      (async (url) => failResponse(url, 404)),
    recipeRunner: async (id, params) => {
      if (!Object.hasOwn(opts.monid, id)) {
        throw new Error(`mock offline for ${id}`);
      }
      const spec = RECIPE_INGREDIENTS[id];
      const raw = opts.monid[id];
      const value = typeof raw === 'function' ? (raw as (p: IngredientParams) => unknown)(params) : raw;
      if (value instanceof Error) throw value;
      return {
        ingredientId: id,
        provider: spec.provider,
        endpoint: spec.endpoint,
        route: 'lockedRoute' in spec ? spec.lockedRoute : undefined,
        usd: spec.unitUsd,
        cached: false,
        fetchedAt: '2026-12-20T12:00:00Z',
        value,
      };
    },
  });
  if (opts.domainCheck) {
    t.mock.method(rt.entityDomainConsistencyService, 'check', opts.domainCheck);
  } else {
    t.mock.method(rt.entityDomainConsistencyService, 'check', async () => {
      throw new Error('offline');
    });
  }
  t.after(() => rt.close());

  const app = createHttpApp(rt);
  const { rawKey } = rt.creditLedger.createAccount({ label: `ce-${opts.recipeId}`, initialCredits: 500 });
  const before = rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  const res = await app.request(recipe.routePath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawKey}` },
    body: JSON.stringify(opts.input),
  });
  const expectedStatus = opts.expectedStatus ?? 200;
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(res.status, expectedStatus, `${opts.recipeId} expected HTTP ${expectedStatus}, got ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const after = rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  assert.equal(before - after, expectedStatus === 200 ? recipe.creditsPerCall : 0, `${opts.recipeId} billing mismatch`);
  if (expectedStatus === 200) {
    recipe.outputSchema.parse(body);
    const bytes = Buffer.byteLength(JSON.stringify(body), 'utf8');
    assert.ok(bytes <= recipe.maxPayloadBytes, `${opts.recipeId} response ${bytes}B > ${recipe.maxPayloadBytes}B`);
  }
  return body;
}

describe('36 Hardened Recipes Counterexample Verification (docs/RECIPE_DEPTH_ROADMAP.md)', () => {
  // ---- Batch 1: First Batch & Wave 1 (8 recipes: R03, R05, R07, R10, R11, R12, R18, R19) ----

  it('R03: excludes 8 off-brand competitor ads and refuses AGGRESSIVE_SCALING on single-period ads', async (t) => {
    const offBrand = Array.from({ length: 8 }, (_, i) => ({
      id: `other-${i}`,
      page_name: `Unrelated Gadget Store ${i}`,
      title: `OtherBrand promo ${i}`,
      link_url: `https://unrelated${i}.example/deal`,
      start_date: '2026-10-01',
      is_active: true,
    }));
    const targetAds = [
      { id: 't1', page_name: 'Ridge', title: 'Ridge Wallet Slim', link_url: 'https://ridge.com/wallet', start_date: '2026-12-18', is_active: true },
      { id: 't2', page_name: 'Ridge', title: 'Ridge KeyCase', link_url: 'https://ridge.com/keys', start_date: '2026-12-19', is_active: true },
    ];
    const body = await runRecipe(t, {
      recipeId: 'R03',
      input: { brand_or_domain: 'ridge.com', platforms: ['meta', 'google'], verify_landing_pages: false },
      monid: {
        facebook_ads: { ads: [...offBrand, ...targetAds] },
        google_ads_serp: { ads: [{ title: 'Ridge Wallet', link: 'https://ridge.com/wallet' }] },
        google_ads_company: {
          ads: Array.from({ length: 12 }, (_, i) => ({
            id: `g-${i}`,
            advertiser_name: 'Ridge',
            domain: 'ridge.com',
            start_date: '2026-12-19',
          })),
        },
      },
    });
    const cov = body.channel_coverage as Record<string, unknown>;
    assert.equal(cov.meta_active_ads, 2, '8 off-brand Meta ads must not inflate target ad count');
    assert.notEqual(body.verdict, 'AGGRESSIVE_SCALING_CLEAN');
    assert.notEqual(body.verdict, 'AGGRESSIVE_SCALING_WITH_DRIFT');
  });

  it('R05: blocks ACCEPT_ASK on $300 ask when reliable same-grade active replacement sits at $100', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R05',
      input: { item_query: '1999 Pokemon Charizard Holo', grade: 'PSA 8', asking_price_usd: 300 },
      monid: {
        ebay_accepted_offers: {
          items: [
            { item_id: 's1', title: '1999 Pokemon Charizard Holo PSA 8', price: 520, currency: 'USD', sold_date: '2024-06-01' },
            { item_id: 's2', title: '1999 Pokemon Charizard Holo PSA 8', price: 560, currency: 'USD', sold_date: '2024-06-15' },
            { item_id: 's3', title: '1999 Pokemon Charizard Holo PSA 8', price: 540, currency: 'USD', sold_date: '2024-07-01' },
          ],
        },
        ebay_search: {
          items: [
            { item_id: 'a1', title: '1999 Pokemon Charizard Holo PSA 8', price: 100, currency: 'USD' },
            { item_id: 'a2', title: '1999 Pokemon Charizard Holo PSA 8', price: 102, currency: 'USD' },
          ],
        },
      },
    });
    assert.notEqual(body.verdict, 'ACCEPT_ASK');
    assert.equal(body.verdict, 'PASS_OVERPRICED');
    const bid = body.bid_decision as Record<string, unknown>;
    assert.ok((bid.max_safe_buy_usd as number) < 100);
  });

  it('R07: ignores tiny ancient traffic dip and escalates on official sunset/EOL notice', async (t) => {
    const ancientDip = await runRecipe(t, {
      recipeId: 'R07',
      input: { domain: 'steadytool.example' },
      monid: {
        g2_profile: {
          name: 'SteadyTool',
          slug: 'steadytool',
          website: 'https://steadytool.example',
          rating: 4.5,
          review_count: 420,
        },
        similarweb_overview: {
          visits: 999_900,
          monthly_visits: [
            { monthUtc: Math.floor(Date.UTC(2022, 0, 1) / 1000), visits: 1_000_000 },
            { monthUtc: Math.floor(Date.UTC(2022, 1, 1) / 1000), visits: 999_900 },
          ],
        },
      },
      publicFetch: async (url) => {
        if (url.includes('/pricing')) return okResponse(url, '<html><body><p>Pro Plan $29/mo</p></body></html>', 'text/html');
        if (url.includes('statuspage') || url.includes('/api/v2/status.json')) {
          return okResponse(url, { status: { indicator: 'none', description: 'All Systems Operational' } });
        }
        return failResponse(url, 404);
      },
    });
    assert.notEqual(ancientDip.verdict, 'REVIEW_BEFORE_RENEWAL');

    const sunsetNotice = await runRecipe(t, {
      recipeId: 'R07',
      input: { domain: 'sunsettingtool.example' },
      monid: {
        g2_profile: {
          name: 'SunsettingTool',
          slug: 'sunsettingtool',
          website: 'https://sunsettingtool.example',
          rating: 4.6,
          review_count: 500,
        },
        similarweb_overview: { visits: 500_000 },
      },
      publicFetch: async (url) => {
        if (url.includes('/pricing')) {
          return okResponse(
            url,
            '<html><body><h1>End of Life Notice</h1><p>This product will sunset and be discontinued on June 30, 2027.</p></body></html>',
            'text/html',
          );
        }
        return failResponse(url, 404);
      },
    });
    assert.equal(sunsetNotice.verdict, 'REVIEW_BEFORE_RENEWAL');
  });

  it('R10: refuses to bill when the only other branch has a conflicting address and phone', async (t) => {
    const body = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R10',
      input: { place_id: 'ChIJ_branch_main', yelp_place_id: 'yelp-wrong-branch' },
      monid: {
        google_maps_reviews: {
          place_id: 'ChIJ_branch_main',
          address: '100 Main St, Austin, TX 78701',
          phone: '+1 512-555-0100',
          reviews: [
            { id: 'g1', rating: 1, text: 'Long wait once', date: '2026-12-19' },
            { id: 'g2', rating: 5, text: 'Great coffee', date: '2026-12-18' },
            { id: 'g3', rating: 5, text: 'Friendly staff', date: '2026-12-17' },
            { id: 'g4', rating: 5, text: 'Always clean', date: '2026-11-10' },
            { id: 'g5', rating: 5, text: 'Fast service', date: '2026-11-09' },
            { id: 'g6', rating: 5, text: 'Nice patio', date: '2026-11-08' },
          ],
        },
        yelp_reviews: {
          business_id: 'yelp-wrong-branch',
          address: '999 Oak Blvd, Dallas, TX 75201',
          phone: '+1 214-555-9999',
          reviews: [
            { id: 'y1', rating: 1, text: 'Terrible closed dirty', date: '2026-12-19' },
            { id: 'y2', rating: 1, text: 'Rude staff', date: '2026-12-18' },
            { id: 'y3', rating: 1, text: 'Awful food', date: '2026-12-17' },
            { id: 'y4', rating: 5, text: 'Older ok', date: '2026-11-10' },
            { id: 'y5', rating: 5, text: 'Older fine', date: '2026-11-09' },
            { id: 'y6', rating: 5, text: 'Older good', date: '2026-11-08' },
          ],
        },
      },
    });
    assert.equal(body.charged, false);
    assert.equal(body.verdict, undefined);
  });

  it('R11: excludes post-cutoff papers and flags dual Google Patents routes as single index', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R11',
      input: { query: 'solid state lithium separator', cutoff_date: '2024-01-01' },
      monid: {
        google_patents: {
          patents: [
            { publication_number: 'US11000001B2', title: 'Solid State Lithium Battery Separator', priority_date: '2022-05-10', publication_date: '2023-01-15' },
            { publication_number: 'US12000002B2', title: 'Solid State Lithium Separator 2025', priority_date: '2025-03-01', publication_date: '2025-06-01' },
          ],
        },
        google_patents_serper: {
          results: [
            { publicationNumber: 'US11000001B2', title: 'Solid State Lithium Battery Separator', priorityUtc: Math.floor(Date.UTC(2022, 4, 10) / 1000) },
          ],
        },
      },
      publicFetch: async (url) => {
        if (url.includes('api.crossref.org')) {
          return okResponse(url, {
            message: {
              items: [
                { DOI: '10.1000/pre-cutoff', title: ['Solid State Lithium Separator Pre-2024'], issued: { 'date-parts': [[2023, 4, 15]] } },
                { DOI: '10.1000/post-cutoff', title: ['Solid State Lithium Separator Post-2024'], issued: { 'date-parts': [[2025, 8, 20]] } },
              ],
            },
          });
        }
        return failResponse(url, 404);
      },
    });
    const papers = body.academic_overlap as Array<{ doi: string }>;
    assert.ok(!papers.some((p) => p.doi === '10.1000/post-cutoff'), 'post-cutoff paper must be excluded');
    assert.ok((body.limitations as string[]).some((l) => /same.*index|not independent/i.test(l)));
  });

  it('R12: collapses reposted identical jobs so reposts do not inflate net-new hiring velocity', async (t) => {
    const recentIso = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const olderIso = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const body = await runRecipe(t, {
      recipeId: 'R12',
      input: { domain: 'repostcorp.example' },
      monid: {
        linkedin_company: { name: 'RepostCorp', website: 'https://repostcorp.example', employee_count: 120 },
        linkedin_jobs: {
          jobs: [
            { job_id: 'li-1', title: 'Staff Backend Engineer', location: 'Remote', company: 'RepostCorp', posted_at: recentIso, reposted: true },
            { job_id: 'li-2', title: 'Staff Backend Engineer', location: 'Remote', company: 'RepostCorp', posted_at: olderIso },
          ],
        },
      },
      publicFetch: async (url) => {
        if (url === 'https://repostcorp.example/careers') {
          return okResponse(url, '<html><body><a href="https://jobs.ashbyhq.com/repostcorp">Open Roles</a></body></html>', 'text/html');
        }
        if (url.includes('api.ashbyhq.com/posting-api/job-board/repostcorp')) {
          return okResponse(url, {
            jobs: [
              { id: 'ash-101', title: 'Staff Backend Engineer', location: 'Remote', publishedAt: olderIso, jobUrl: 'https://jobs.ashbyhq.com/repostcorp/ash-101' },
              { id: 'ash-102', title: 'Staff Backend Engineer', location: 'Remote', publishedAt: recentIso, jobUrl: 'https://jobs.ashbyhq.com/repostcorp/ash-102' },
              { id: 'ash-103', title: 'Staff Backend Engineer', location: 'Remote', publishedAt: recentIso, jobUrl: 'https://jobs.ashbyhq.com/repostcorp/ash-103' },
              { id: 'ash-104', title: 'Product Designer', location: 'Remote', publishedAt: recentIso, jobUrl: 'https://jobs.ashbyhq.com/repostcorp/ash-104' },
            ],
          });
        }
        return failResponse(url, 404);
      },
    });
    const board = body.official_board as { open_postings: number } | null;
    const vel = body.posting_velocity as { recent_30d: number; prior_30d: number; change_pct: number } | null;
    assert.ok(board);
    assert.equal(board.open_postings, 2, 'two reposted copies of Staff Backend Engineer must collapse into one');
    assert.ok(vel, 'Ashby board with dated roles in both 30d windows should emit velocity');
    assert.equal(vel.prior_30d, 1);
    assert.equal(vel.recent_30d, 1, 'reposted copies must retain earliest timestamp and not inflate recent_30d');
    assert.equal(vel.change_pct, 0);
    assert.equal(body.verdict, 'LEVEL');
    assert.equal(body.linkedin_job_sample, 1);
    assert.ok((body.limitations as string[]).some((l) => /collapsed.*reposted/i.test(l)));
  });

  it('R18: ignores stale >24m funding & unrelated-employer jobs, while active_rfp_notice overrides low priority', async (t) => {
    const staleCase = await runRecipe(t, {
      recipeId: 'R18',
      input: { domain: 'quietco.example', company_name: 'QuietCo', product_pitch_category: 'security' },
      monid: {
        dataforseo_domain_tech: { technologies: { analytics: ['GA4'] } },
        linkedin_company: { name: 'QuietCo', employee_count: 40 },
        similarweb_overview: { monthlyVisits: 50_000 },
        g2_profile: { rating: 4.1, review_count: 20 },
        fundable_company: { total_funding_usd: 80_000_000, latest_round: 'Series B', latest_round_date: '2021-01-15' },
        linkedin_jobs: {
          jobs: [
            { title: 'VP Security', company_name: 'OtherMegaCorp' },
            { title: 'Security Engineer', company_name: 'DifferentVendor Inc' },
            { title: 'CISO', company_name: 'Unrelated Co' },
          ],
        },
      },
    });
    const acct = staleCase.account_intelligence as Record<string, unknown>;
    assert.equal(acct.open_jobs_count, 0, 'unrelated employer jobs must not be counted');
    assert.notEqual(staleCase.verdict, 'HIGH_PRIORITY_BUYING_WINDOW');

    const rfpCase = await runRecipe(t, {
      recipeId: 'R18',
      input: {
        domain: 'quietco.example',
        company_name: 'QuietCo',
        product_pitch_category: 'security',
        active_rfp_notice: 'RFP-2026-SEC-09 Enterprise SIEM Procurement',
      },
      monid: {
        dataforseo_domain_tech: { technologies: { analytics: ['GA4'] } },
        linkedin_company: { name: 'QuietCo', employee_count: 40 },
        similarweb_overview: { monthlyVisits: 50_000 },
        g2_profile: { rating: 4.1, review_count: 20 },
      },
    });
    assert.equal(rfpCase.verdict, 'HIGH_PRIORITY_BUYING_WINDOW');
  });

  it('R19: marks schema-drifted Google site: SERP as parse failure instead of de-indexation penalty', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R19',
      input: { domain: 'cleanbrand.example', asking_price_usd: 8000 },
      monid: {
        ahrefs_domain_rating: { domain_rating: 55, ahrefs_rank: 25_000 },
        ahrefs_backlinks_stats: { live: 12_000, all_time: 14_000, live_refdomains: 420, all_time_refdomains: 480 },
        similarweb_overview: { monthlyVisits: 85_000 },
        // Drifted schema: unrecognized keys instead of organic_results/results/items
        google_search: { serp_v9_payload: [{ weird_field: 'https://cleanbrand.example' }] },
      },
    });
    const idx = body.indexation_and_history as Record<string, unknown>;
    assert.equal(idx.google_indexed_sample_count, null);
    assert.notEqual(body.verdict, 'HIGH_PENALTY_OR_PBN_RISK');
    assert.ok((body.limitations as string[]).some((l) => /schema|parse|unrecognized|index/i.test(l)));
  });

  // ---- Batch 2: High-Consequence 8 Recipes (R15, R16, R20, R25, R27, R42, R43, R48) ----

  it('R15: prevents cross-event resonance and flags missing orderbook depth as observed spread only', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R15',
      input: { category: 'economics', query: 'Fed rate cut March' },
      monid: {
        surf_pm_pairs: {
          pairs: [
            { title: 'Will Fed cut rates in March?', polymarket_yes: 0.42, kalshi_yes: 0.56 },
          ],
        },
        surf_polymarket_smart_money: {
          markets: [
            { title: 'Will Bitcoin reach 150k by December?', buy_usd: 450_000, sell_usd: 10_000, wallets: 22 },
          ],
        },
        blockrun_uma_markets: { markets: [{ title: 'No active disputes', disputed: false }] },
      },
    });
    assert.notEqual(body.verdict, 'ARBITRAGE_AND_SMART_ALIGNED');
    assert.ok((body.limitations as string[]).some((l) => /orderbook|depth|observed|different|align/i.test(l)));
  });

  it('R16: normalizes 5-pack $50 vs 1-unit $10 to 1.0x multiple and downgrades material/capacity mismatch', async (t) => {
    const packCase = await runRecipe(t, {
      recipeId: 'R16',
      input: { cn_keyword: '硅胶手机支架', en_keyword: 'silicone phone stand', fx_cny_per_usd: 7.0 },
      monid: {
        xiaohongshu_search: { notes: [{ title: '硅胶手机支架', likes: 800 }] },
        alibaba1688_search: { items: [{ title: '硅胶手机支架 1个装', price: 70, moq: 50 }] }, // 70 CNY / 7 = $10 per unit
        amazon_search: { organic_results: [{ title: 'Silicone Phone Stand (5-Pack)', price: 50, rating: 4.5 }] }, // $50 / 5 = $10/unit
      },
    });
    const gap = packCase.global_retail_gap as Record<string, unknown>;
    assert.equal(gap.retail_to_factory_multiple, 1);
    assert.notEqual(packCase.verdict, 'HIGH_ARBITRAGE_OPPORTUNITY');

    const specMismatch = await runRecipe(t, {
      recipeId: 'R16',
      input: { cn_keyword: '塑料水杯 300ml', en_keyword: 'titanium bottle 1000ml', fx_cny_per_usd: 7.0 },
      monid: {
        xiaohongshu_search: { notes: [{ title: '水杯', likes: 1200 }] },
        alibaba1688_search: { items: [{ title: '塑料水杯 300ml', price: 14, moq: 20 }] },
        amazon_search: { organic_results: [{ title: 'Titanium Insulated Bottle 1000ml', price: 45, rating: 4.8 }] },
      },
    });
    assert.notEqual(specMismatch.verdict, 'HIGH_ARBITRAGE_OPPORTUNITY');
  });

  it('R20: refuses clean buy verdict when NHTSA recalls fail and forces walk-away on open unremedied recall', async (t) => {
    const unverifiedRecalls = await runRecipe(t, {
      recipeId: 'R20',
      input: { vin: '5YJ3E1EA5PF512345', asking_price_usd: 22_000 },
      monid: {
        carfax_value: { onePrice: 28_500, valueBadge: 'GREAT' },
        carfax_history: { accidents: 0, owners: 1, serviceRecords: 8, fleetUse: false },
        edmunds_vehicle: { year: 2023, make: 'Tesla', model: 'Model 3', price: 27_800, mileage: 15_000 },
      },
      publicFetch: async (url) => failResponse(url, 503),
    });
    assert.notEqual(unverifiedRecalls.verdict, 'BUY_GOOD_DEAL');
    assert.notEqual(unverifiedRecalls.verdict, 'FAIR_MARKET');

    const openRecall = await runRecipe(t, {
      recipeId: 'R20',
      input: { vin: '5YJ3E1EA5PF512345', asking_price_usd: 22_000 },
      monid: {
        carfax_value: { onePrice: 28_500, valueBadge: 'GREAT' },
        carfax_history: { accidents: 0, owners: 1, serviceRecords: 8, fleetUse: false, openRecalls: 1 },
        edmunds_vehicle: { year: 2023, make: 'Tesla', model: 'Model 3', price: 27_800, mileage: 15_000 },
      },
      publicFetch: async (url) => {
        if (url.includes('api.nhtsa.gov/recalls/recallsByVehicle')) {
          return okResponse(url, {
            results: [{ NHTSACampaignNumber: '25V001000', Component: 'AIR BAGS', Summary: 'Open unremedied inflator defect' }],
          });
        }
        return failResponse(url, 404);
      },
    });
    assert.equal(openRecall.verdict, 'WALK_AWAY_HISTORY_OR_RECALL');
  });

  it('R25: reports 0% holder real yield when protocol has high revenue but zero holder distribution', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R25',
      input: { protocol: 'feekeep', token_symbol: 'KEEP' },
      monid: {
        surf_project_detail: { name: 'FeeKeep', market_cap_usd: 100_000_000, fdv_usd: 120_000_000, tvl_usd: 500_000_000 },
        surf_defi_metrics: { revenue_30d_usd: 5_000_000, holder_revenue_30d_usd: 0, holders_distribution_usd: 0 },
        defillama_emissions: { protocols: [{ name: 'FeeKeep', unlocked_pct: 80 }] },
      },
    });
    const fund = body.fundamentals as Record<string, unknown>;
    assert.equal(fund.real_yield_revenue_to_mcap_pct, 0);
    assert.notEqual(body.verdict, 'SUSTAINABLE_REAL_YIELD');
  });

  it('R27: rejects subdomain/lookalike host notsnowflake.com and unlinked text mentions as citations', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R27',
      input: { prompt: 'best cloud data warehouse', brand: 'Snowflake', brand_domain: 'snowflake.com', competitors: ['Databricks'] },
      monid: {
        chatgpt_ask: { text: 'Snowflake is popular for warehousing.', sources: [{ url: 'https://notsnowflake.com/guide' }] },
        gemini_ask: { text: 'Snowflake and Databricks are leading options.', citations: ['https://fake-snowflake.com/blog'] },
        google_ai_mode: { answer: 'Visit Snowflake at snowflake.com in plain text only.', sources: [] },
        bing_ai_mode: { text: 'Snowflake works well.', citations: [] },
        google_ai_overview: { text: 'Snowflake overview', references: [{ link: 'https://evilsnowflake.com/docs' }] },
      },
    });
    const sov = body.share_of_voice as Record<string, unknown>;
    assert.equal(sov.engines_citing_domain, 0);
    assert.equal(sov.brand_citation_rate_pct, 0);
  });

  it('R42: disables positional statute backfill and blocks clean recall verdict when CPSC/FDA fail', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R42',
      input: { citations: ['16 C.F.R. 1213', '15 U.S.C. 2063'], product_or_topic: 'bunk bed guardrail', agency_focus: 'cpsc' },
      monid: {
        vaquill_us_statutes: {
          results: [
            { citation: '42 U.S.C. § 1983', title: 'Civil action for deprivation of rights', status: 'IN_FORCE' },
          ],
        },
        exa_search: { results: [{ title: 'General safety blog', url: 'https://blog.example/safety' }] },
      },
      publicFetch: async (url) => failResponse(url, 503),
    });
    const st = body.statute_verification as Record<string, unknown>;
    assert.equal(st.resolved_count, 0, 'unrelated 42 U.S.C. 1983 must never backfill 16 C.F.R. 1213');
    assert.notEqual(body.verdict, 'STATUTES_VERIFIED_CLEAN_RECALLS');

    // Even when statutes resolve cleanly, unavailable CPSC/FDA recall feeds block CLEAN_RECALLS
    const recallsDown = await runRecipe(t, {
      recipeId: 'R42',
      input: { citations: ['16 C.F.R. 1213'], product_or_topic: 'bunk bed guardrail', agency_focus: 'cpsc' },
      monid: {
        vaquill_us_statutes: {
          results: [{ citation: '16 C.F.R. 1213', title: 'Safety Standard for Entrapment Hazards in Bunk Beds', status: 'IN_FORCE' }],
        },
        exa_search: { results: [{ title: 'CPSC guidance', url: 'https://cpsc.gov/guidance' }] },
      },
      publicFetch: async (url) => failResponse(url, 503),
    });
    assert.notEqual(recallsDown.verdict, 'STATUTES_VERIFIED_CLEAN_RECALLS');
  });

  it('R43: refuses VERIFIED_PHYSICAL_MERCHANT without Lob receipt or without operating footprint', async (t) => {
    // Missing Lob deliverability receipt + high traffic
    const noLob = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R43',
      input: {
        business_name: 'HighTraffic Shell',
        primary_line: '100 Market St',
        city: 'San Francisco',
        state: 'CA',
        zip_code: '94105',
        domain: 'hightraffic.example',
      },
      monid: {
        similarweb_overview: { monthlyVisits: 9_000_000 },
        google_maps_reviews: { reviews: [{ rating: 4.8, text: 'Great office' }] },
      },
    });
    assert.notEqual(noLob.verdict, 'VERIFIED_PHYSICAL_MERCHANT');

    // Deliverable Lob address alone with zero operating footprint
    const lobOnly = await runRecipe(t, {
      recipeId: 'R43',
      input: {
        business_name: 'Empty Office LLC',
        primary_line: '100 Market St',
        city: 'San Francisco',
        state: 'CA',
        zip_code: '94105',
        domain: 'emptyoffice.example',
      },
      monid: {
        lob_address_verify: {
          deliverability: 'deliverable',
          primary_line: '100 MARKET ST',
          deliverability_analysis: { dpv_cmra: 'N', dpv_vacant: 'N' },
          components: { address_type: 'commercial' },
        },
        similarweb_overview: { monthlyVisits: 0 },
      },
    });
    assert.notEqual(lobOnly.verdict, 'VERIFIED_PHYSICAL_MERCHANT');
  });

  it('R48: treats uninspectable DNS TXT as unknown and never claims CVEs for unversioned components', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R48',
      input: { domain: 'unversioned.example', npm_packages: ['react'] },
      monid: {
        dataforseo_domain_tech: { technologies: { javascript_frameworks: ['React'], web_servers: ['Nginx'] } },
        strale_ssl_check: { valid: true, days_remaining: 90, issuer: 'DigiCert' },
        // DNS response has NS records but omits TXT entirely (not inspectable)
        strale_dns_lookup: { records: { A: ['93.184.216.34'], NS: ['ns1.example.com'] } },
      },
      publicFetch: async (url) => {
        if (url.includes('api.deps.dev')) {
          return okResponse(url, {
            versions: [{ isDefault: true, versionKey: { version: '18.2.0' }, advisoryKeys: [{ id: 'GHSA-fake-9999' }] }],
          });
        }
        return failResponse(url, 404);
      },
    });
    const posture = body.external_posture as Record<string, unknown>;
    assert.equal(posture.dns_has_spf, null);
    assert.equal(posture.dns_has_dmarc, null);
    const supply = body.supply_chain_advisories as Record<string, unknown>;
    assert.equal(supply.osv_advisories_found, 0, 'unversioned component must not assert confirmed CVEs');
  });

  // ---- Batch 3: Wave 2 Remaining 6 Recipes (R22, R23, R26, R28, R29, R30) ----

  it('R22: withholds pay advice without a quote and rejects a lone review without salary data', async (t) => {
    const noOffer = await runRecipe(t, {
      recipeId: 'R22',
      input: { company_slug: 'acme', company_name: 'Acme', job_family_slug: 'software-engineer' },
      monid: {
        levels_company: { name: 'Acme', vesting: '25/25/25/25' },
        levels_salary_data: { levels: [{ medianTotalComp: 240_000, medianBase: 175_000 }] },
        indeed_company_reviews: { reviews: [{ rating: 4.2, text: 'Solid engineering' }] },
      },
    });
    assert.equal(noOffer.verdict, 'LIMITED_EVIDENCE');

    const singleReviewOnly = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R22',
      input: { company_slug: 'acme', company_name: 'Acme', job_family_slug: 'software-engineer', offer_total_comp_usd: 220_000 },
      monid: {
        levels_company: { name: 'Acme', vesting: '25/25/25/25' },
        indeed_company_reviews: { reviews: [{ rating: 4.0, text: 'Nice place' }] },
      },
    });
    assert.equal(singleReviewOnly.charged, false);
    assert.equal(singleReviewOnly.verdict, undefined);
  });

  it('R23: returns null primary when all models miss SLA and recomputes cleanly across workloads', async (t) => {
    const strictFail = await runRecipe(t, {
      recipeId: 'R23',
      input: { workload: 'coding', max_blended_usd_per_1m: 0.2, min_tokens_per_sec: 500, min_quality_score: 90 },
      monid: {
        aa_llm_leaderboard: {
          models: [
            { name: 'CheapSlow', provider: 'HostA', intelligence_index: 50, input_price: 0.1, output_price: 0.1, tokens_per_second: 40 },
            { name: 'SmartPricey', provider: 'HostB', intelligence_index: 95, input_price: 15, output_price: 60, tokens_per_second: 80 },
          ],
        },
        lmarena_coding_models: { models: [{ name: 'SmartPricey', elo: 1400 }] },
      },
    });
    assert.equal(strictFail.verdict, 'NO_MODEL_MEETS_SLA');
    assert.equal(strictFail.recommended_primary, null);
    assert.deepEqual(strictFail.pareto_frontier, []);

    const sharedModels = {
      aa_llm_leaderboard: {
        models: [
          { name: 'UltraFastTiny', provider: 'FastCo', intelligence_index: 58, coding_index: 52, input_price: 0.2, output_price: 0.4, tokens_per_second: 220, ttft_seconds: 0.2 },
          { name: 'DeepCoderPro', provider: 'CodeCo', intelligence_index: 88, coding_index: 94, input_price: 2.0, output_price: 4.0, tokens_per_second: 75, ttft_seconds: 0.9 },
        ],
      },
      lmarena_coding_models: { models: [{ name: 'DeepCoderPro', elo: 1420 }, { name: 'UltraFastTiny', elo: 1120 }] },
    };
    const codingRes = await runRecipe(t, {
      recipeId: 'R23',
      input: { workload: 'coding', max_blended_usd_per_1m: 5, min_tokens_per_sec: 50, min_quality_score: 70 },
      monid: sharedModels,
    });
    const extractRes = await runRecipe(t, {
      recipeId: 'R23',
      input: { workload: 'high_throughput_extraction', max_blended_usd_per_1m: 5, min_tokens_per_sec: 150 },
      monid: sharedModels,
    });
    assert.equal((codingRes.recommended_primary as Record<string, unknown>)?.model, 'DeepCoderPro');
    assert.equal((extractRes.recommended_primary as Record<string, unknown>)?.model, 'UltraFastTiny');
  });

  it('R26: refuses VERIFIED_CREDIBLE_AGENCY when Clutch has 4.9 headline, 0 readable reviews and Trustpilot fails', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R26',
      input: { clutch_slug: 'ghostagency', domain: 'ghostagency.example' },
      monid: {
        clutch_company_profile: { name: 'GhostAgency', rating: 4.9, review_count: 40, employees: '50-249' },
        clutch_company_reviews: { reviews: [{ rating: 5, text: '' }] },
        google_search: { organic_results: [{ title: 'GhostAgency', snippet: 'GhostAgency portfolio' }] },
        ahrefs_domain_rating: { domain_rating: 45 },
      },
    });
    assert.equal(body.verdict, 'LIMITED_EVIDENCE');
    assert.equal((body.clutch_signals as Record<string, unknown>).reviews_sampled, 0);
  });

  it('R28: drops unrelated-employer jobs and flags severe funding-vs-traffic conflict', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R28',
      input: { domain: 'stealthstartup.example', company_name: 'StealthStartup' },
      monid: {
        velabreakout_company: { summary: 'Rising startup', signals: [{ direction: 'rising' }, { direction: 'rising' }] },
        similarweb_overview: { monthlyVisits: 1_200 },
        linkedin_jobs: {
          jobs: [
            { title: 'ML Engineer', company_name: 'MegaCloud Corp' },
            { title: 'Frontend Dev', company_name: 'Unrelated Labs' },
          ],
        },
        fundable_company: { total_funding_usd: 120_000_000, latest_stage: 'Series C' },
      },
    });
    const traction = body.traction_and_growth as Record<string, unknown>;
    assert.equal(traction.linkedin_open_roles, 0);
    assert.notEqual(body.verdict, 'CONFIRMED_BREAKOUT_MOMENTUM');
    assert.ok((body.limitations as string[]).some((l) => /conflict|traffic|verify|divergence/i.test(l)));
  });

  it('R29: refuses IPO readiness when no calendar issuer or EDGAR S-1 matches despite huge traffic', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R29',
      input: { company_name: 'PrivateBuzzCo', domain: 'privatebuzz.example' },
      monid: {
        stockanalysis_ipo_calendar: { ipos: [{ company: 'TotallyDifferentCorp', ticker: 'TDC' }] },
        similarweb_overview: { monthlyVisits: 50_000_000 },
        indeed_company_reviews: { reviews: [{ rating: 4.6, text: 'Great culture' }] },
      },
    });
    const ipo = body.ipo_filing_status as Record<string, unknown>;
    assert.equal(ipo.calendar_matched, false);
    assert.equal(ipo.edgar_s1_filings_count, 0);
    assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  });

  it('R30: never assigns Charlotte metro gas price to Raleigh when Raleigh is absent from AAA rows', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R30',
      input: { city_state: 'Raleigh, NC', state_code: 'NC', household_income_usd: 135_000 },
      monid: {
        zillow_neighborhood: { typicalHomeValue: 440_000, typicalRent: 2100 },
        homes_for_rent: { listings: [{ price: 2050 }, { price: 2150 }] },
        census_query: { raw_data: [{ median_household_income: 88_000 }] },
        aaa_gas_metro: { metros: [{ metro: 'Charlotte-Gastonia-Concord', regular: 3.19 }, { metro: 'Asheville', regular: 3.31 }] },
      },
    });
    const env = body.cost_and_environment as Record<string, unknown>;
    assert.equal(env.aaa_matched_metro, null);
    assert.equal(env.aaa_metro_gas_regular_usd, null);
    assert.equal(env.est_monthly_housing_plus_fuel_usd, null);
  });

  // ---- Batch 4: Wave 3 & Wave 4 Remaining 14 Recipes (R31–R37, R39–R41, R44–R45, R47, R50) ----

  it('R31: blocks HIGH_ALPHA_ARBITRAGE when caller target $34.99 conflicts with $7 Amazon US spot', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R31',
      input: { cn_keyword: '硅胶防滑垫', en_keyword: 'silicone grip pad', target_us_retail_usd: 34.99 },
      monid: {
        douyin_live_product_search: { data: [{ product_id: '3691234567890', price_cny: 19, sales: 12_000 }] },
        alibaba1688_search: { data: [{ price_min: 35 }] }, // ~$4.86 FOB
        google_trends_interest: { data: [{ value: 40 }, { value: 90 }] },
        amazon_search: { organic_results: [{ price: 6.99 }, { price: 7.01 }] },
      },
    });
    assert.notEqual(body.verdict, 'HIGH_ALPHA_ARBITRAGE');
    assert.ok((body.limitations as string[]).some((l) => /conflict|spot|amazon/i.test(l)));
  });

  it('R32: blocks GREENFIELD_HIGH_INTENT on missing transcript and ignores "broken link" complaint as buyer intent', async (t) => {
    const noTranscript = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R32',
      input: { category_query: 'standing desk review', brand_name: 'FlexiSpot' },
      monid: {
        youtube_search: { video_results: [{ video_id: 'dQw4w9WgXcQ', title: 'Standing Desk Review' }] },
        youtube_comments: { comments: [{ text: 'The broken link in the description does not work!' }] },
        dataforseo_youtube_comments: { items: [{ comment: 'Link is broken, cannot open page.' }] },
      },
    });
    assert.equal(noTranscript.charged, false);
    assert.equal(noTranscript.verdict, undefined);
    const offTopic = await runRecipe(t, {
      recipeId: 'R32', input: { category_query: 'standing desk review', brand_name: 'FlexiSpot' },
      monid: {
        youtube_search: { video_results: [{ video_id: 'dQw4w9WgXcQ', title: 'Standing Desk Review' }] },
        youtube_transcript: { text: 'Comparison without a sponsor.' },
        youtube_comments: { comments: [{ text: 'The broken link in the description does not work!' }] },
        dataforseo_youtube_comments: { items: [{ comment: 'Link is broken, cannot open page.' }] },
      },
    });
    const aud = offTopic.audience_response as Record<string, unknown>;
    assert.equal(aud.buyer_intent_comments, 0);
  });

  it('R33: refuses MAP_COMPLIANT_CLEAN with 1688-only hits and frames low price as gray-market leak, not proven counterfeit', async (t) => {
    const wholesaleOnly = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R33',
      input: { brand_name: 'Stanley', product_query: 'Stanley Quencher 40oz', map_price_usd: 45 },
      monid: {
        channel3_brands_search: { brands: [{ id: 'br_stanley', name: 'Stanley' }] },
        alibaba1688_search: { data: [{ price_min: 22 }, { price_min: 25 }] },
        walmart_search: { results: [] },
        ebay_search: { results: [] },
        google_shopping: { shopping_results: [] },
      },
    });
    assert.equal(wholesaleOnly.charged, false);
    assert.equal(wholesaleOnly.verdict, undefined);

    const undercut = await runRecipe(t, {
      recipeId: 'R33',
      input: { brand_name: 'Stanley', product_query: 'Stanley Quencher 40oz', map_price_usd: 45 },
      monid: {
        channel3_brands_search: { brands: [{ id: 'br_stanley', name: 'Stanley' }] },
        walmart_search: { results: [{ price: 24.99 }, { price: 26.5 }] },
        ebay_search: { results: [{ price: 22.0 }] },
        google_shopping: { shopping_results: [{ price: 45.0 }] },
        alibaba1688_search: { data: [{ price_min: 22 }] },
      },
    });
    assert.ok((undercut.limitations as string[]).some((l) => /counterfeit|gray-market|authenticity/i.test(l)));
  });

  it('R34: prevents unlabeled trending board row from matching arbitrary hashtag and marks content-trend-only without sales', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R34',
      input: { hashtag: 'ledfacemask', product_keyword: 'led face mask' },
      monid: {
        tiktok_hashtag_posts: { items: [{ stats: { playCount: 800_000, diggCount: 50_000, commentCount: 900, shareCount: 2500 } }] },
        tiktok_trending_hashtags: { results: [{ rank: 1, publish_cnt: 999_000 }, { hashtag_name: 'fyp', publish_cnt: 500_000 }] },
        google_trends_interest: { data: [{ value: 30 }, { value: 65 }] },
      },
    });
    const tv = body.tiktok_velocity as Record<string, unknown>;
    assert.equal(tv.in_market_trending_board, false);
    assert.equal(tv.trending_board_rank, null);
    assert.ok((body.limitations as string[]).some((l) => /content trend|sales|shop/i.test(l)));
  });

  it('R35: blocks ORGANIC_HIGH_CONVERSION on 0 notes/0 reviews and on missing order/sales attribution', async (t) => {
    const emptyNotes = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R35',
      input: { keyword: '物理防晒霜' },
      monid: {
        xiaohongshu_search: { data: [] },
        xiaohongshu_product_search: { data: [] },
        taobao_search: { data: [{ price_cny: 88 }, { price_cny: 92 }] },
        google_search: { organic_results: [{ title: '防晒霜', snippet: '普通介绍' }] },
      },
    });
    assert.equal(emptyNotes.charged, false);
    assert.equal(emptyNotes.verdict, undefined);

    const noSales = await runRecipe(t, {
      recipeId: 'R35',
      input: { keyword: '物理防晒霜' },
      monid: {
        xiaohongshu_search: { data: [{ like_count: 900, is_ad: false }, { like_count: 700, is_ad: false }] },
        xiaohongshu_product_search: { data: [{ product_id: '65a1b2c3d4e5f6a7b8c9d0e1', price_cny: 89 }] },
        xiaohongshu_product_detail: { data: { product_id: '65a1b2c3d4e5f6a7b8c9d0e1', price_cny: 89 } },
        xiaohongshu_reviews: { data: [{ rating: 5, content: '很清爽' }] },
        taobao_search: { data: [{ price_cny: 86 }] },
        google_search: { organic_results: [{ title: '物理防晒霜测评', snippet: '肤感温和' }] },
      },
    });
    assert.equal(noSales.verdict, 'LIMITED_EVIDENCE');
    assert.match(String(noSales.summary), /observable sentiment only/i);
  });

  it('R36: refuses SCALING_OMNICHANNEL_WINNER when Shopify is unverified, Trustpilot rating missing, and only 2 ads exist', async (t) => {
    const body = await runRecipe(t, {
      recipeId: 'R36',
      input: { domain: 'smallbrand.example', brand_name: 'SmallBrand' },
      monid: {
        similarweb_overview: { monthlyVisits: 400_000 },
        dataforseo_domain_tech: { technologies: { cms: ['Webflow'] } },
        facebook_ads: { results: [{ id: 'ad1', page_name: 'SmallBrand' }, { id: 'ad2', page_name: 'SmallBrand' }] },
        trustpilot_review_summary: { numberOfReviews: 0 },
      },
    });
    assert.equal(body.verdict, 'LIMITED_EVIDENCE');
    assert.equal((body.store_and_stack as Record<string, unknown>).shopify_detected, false);
    assert.equal((body.customer_trust as Record<string, unknown>).trustpilot_rating, null);
  });

  it('R37: never backfills fake 4.5 ratings when missing and withdraws switch recommendation on blocked data portability', async (t) => {
    const missingRatings = await runRecipe(t, {
      recipeId: 'R37',
      input: { product_name: 'OpaqueERP' },
      monid: {
        g2_search_software: { results: [{ name: 'OpaqueERP', slug: 'opaque-erp' }] },
        g2_alternatives: { alternatives: [{ name: 'AltERP', rating: 4.4 }] },
        capterra_search_software: { results: [{ name: 'OpaqueERP', review_count: 2 }] },
        reddit_search: { posts: [{ title: 'Anyone moving off OpaqueERP?' }] },
      },
    });
    const base = missingRatings.incumbent_baseline as Record<string, unknown>;
    assert.equal(base.g2_rating, null);
    assert.equal(base.capterra_avg_rating, null);

    const lockedIn = await runRecipe(t, {
      recipeId: 'R37',
      input: { product_name: 'LockInCRM', data_portability_blocked: true },
      monid: {
        g2_search_software: { results: [{ name: 'LockInCRM', slug: 'lockin-crm', rating: 3.1, review_count: 400 }] },
        g2_alternatives: { alternatives: [{ name: 'OpenCRM', rating: 4.7 }] },
        capterra_search_software: { results: [{ name: 'LockInCRM', rating: 3.0 }] },
        reddit_search: {
          posts: [
            { title: 'Switching from LockInCRM because pricing doubled' },
            { title: 'Migrating off LockInCRM after bad support' },
            { title: 'Leaving LockInCRM this quarter' },
            { title: 'Ditching LockInCRM for OpenCRM' },
          ],
        },
      },
    });
    assert.equal(lockedIn.verdict, 'STRONG_INCUMBENT_LOCK_IN');
  });

  it('R39: blocks BALANCED_OTA_PARITY with 1 priced OTA and separates refundable vs non-refundable rates', async (t) => {
    const singleChannel = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R39',
      input: { destination_or_hotel: 'Downtown Austin TX', check_in: '2027-02-10', check_out: '2027-02-13' },
      monid: {
        serpapi_google_hotels: { properties: [{ name: 'Hotel A', rate_per_night: { extracted_lowest: 210 } }] },
        booking_search: { results: [] },
        airbnb_search: { results: [] },
      },
    });
    assert.equal(singleChannel.charged, false);
    assert.equal(singleChannel.verdict, undefined);

    const policyMismatch = await runRecipe(t, {
      recipeId: 'R39',
      input: { destination_or_hotel: 'Downtown Austin TX', check_in: '2027-02-10', check_out: '2027-02-13' },
      monid: {
        serpapi_google_hotels: {
          properties: [{ name: 'Hotel A', rate_per_night: { extracted_lowest: 260 }, free_cancellation: true }],
        },
        booking_search: {
          results: [{ hotel_name: 'Hotel A', price_per_night: 150, non_refundable: true }],
        },
        airbnb_search: { results: [] },
      },
    });
    const parity = policyMismatch.ota_parity as Record<string, unknown>;
    assert.equal(parity.max_channel_spread_pct, null);
    assert.equal(policyMismatch.verdict, 'LIMITED_EVIDENCE');
  });

  it('R40: never extrapolates keyword #1 AI Overview to keyword #2 and is invariant to shuffled Ahrefs order', async (t) => {
    const kwA = { keyword: 'what is issue tracking', volume: 12_000, difficulty: 20, cpc: 0.4 };
    const kwB = { keyword: 'enterprise issue tracker pricing', volume: 4_500, difficulty: 28, cpc: 18.0 };
    const makeMocks = (rows: unknown[]): MonidMocks => ({
      ahrefs_keywords_overview: { keywords: rows },
      ahrefs_domain_rating: { domain_rating: { domain_rating: 65 } },
      google_trends_interest: { data: [{ date: '2026-01-01', value: 50 }, { date: '2026-12-01', value: 80 }] },
      google_ai_overview: (params: IngredientParams) =>
        String(params.q).includes('what is')
          ? { has_ai_overview: true, text: 'Issue tracking software records and manages engineering tasks across teams.' }
          : { has_ai_overview: false, text_blocks: [] },
    });

    const run1 = await runRecipe(t, {
      recipeId: 'R40',
      input: { domain: 'linear.app', keywords: [kwA.keyword, kwB.keyword], country: 'us' },
      monid: makeMocks([kwA, kwB]),
    });
    const run2 = await runRecipe(t, {
      recipeId: 'R40',
      input: { domain: 'linear.app', keywords: [kwA.keyword, kwB.keyword], country: 'us' },
      monid: makeMocks([kwB, kwA]),
    });

    const bp1 = run1.keyword_blueprint as Array<Record<string, unknown>>;
    const bp2 = run2.keyword_blueprint as Array<Record<string, unknown>>;
    assert.equal(bp1[0]?.ai_cannibalization_risk, 'high');
    assert.equal(bp1[1]?.ai_cannibalization_risk, 'low', 'keyword #1 AI Overview must not extrapolate to keyword #2');
    assert.deepEqual(bp1, bp2, 'shuffling Ahrefs response order must not alter per-keyword results');
    assert.equal(run1.verdict, run2.verdict);
  });

  it('R41: blocks reachability on empty contacts or unknown MX, uses the Pro cap and marks budget skips', async (t) => {
    const unknownMx = await runRecipe(t, {
      recipeId: 'R41',
      input: {
        domain: 'nonexistent-mx-9f8e7d.invalid',
        company_name: 'GhostCorp',
        linkedin_profile_url: 'https://www.linkedin.com/in/founder-test',
      },
      monid: {
        hunterio_domain_search: {
          data: {
            pattern: '{first}',
            accept_all: false,
            emails: [
              { value: 'ceo@nonexistent-mx-9f8e7d.invalid', verification: { status: 'valid' }, confidence: 98 },
              { value: 'cto@nonexistent-mx-9f8e7d.invalid', verification: { status: 'valid' }, confidence: 96 },
            ],
          },
        },
        apollo_org_enrich: { organization: { name: 'GhostCorp', estimated_num_employees: 80, industry: 'SaaS' } },
        fundable_company: { total_funding_usd: 25_000_000, stage: 'Series A' },
        linkedpulse_activity_check: { active: true, days_since_last_activity: 2 },
      },
    });
    const mail = unknownMx.mail_and_contacts as Record<string, unknown>;
    assert.equal(mail.dns_has_mx, null);
    assert.equal(unknownMx.verdict, 'LIMITED_EVIDENCE');
    const sources = unknownMx.sources as Array<{ status: string; source: string }>;
    assert.ok(sources.some(s => s.source.startsWith('linkedpulse:') && s.status === 'OK'));
    assert.deepEqual(sources.filter(s => s.status === 'SKIPPED').map(s => s.source), ['fundable:/company']);
    assert.equal((unknownMx.meta as Record<string, unknown>).upstream_cost_cap_usd, 0.12);

    // Empty contact list must also never certify reachability
    const noContacts = await runRecipe(t, {
      recipeId: 'R41',
      input: { domain: 'linear.app', company_name: 'Linear' },
      monid: {
        hunterio_domain_search: { data: { pattern: '{first}', accept_all: false, emails: [] } },
        apollo_org_enrich: { organization: { name: 'Linear', estimated_num_employees: 85, industry: 'Software' } },
        fundable_company: { total_funding_usd: 52_000_000, stage: 'Series B' },
      },
    });
    const ordinary = noContacts.sources as Array<{ status: string; kind: string }>;
    assert.equal(ordinary.filter(s => s.kind === 'monid' && s.status === 'OK').length, 3);
    assert.ok(!ordinary.some(s => s.status === 'SKIPPED'));
    assert.notEqual(noContacts.verdict, 'HIGH_REACHABILITY_DECISION_READY');
    assert.notEqual(noContacts.verdict, 'REACHABLE_CATCH_ALL_CAUTION');

    // Tight budget cap must explicitly emit SKIPPED receipt
    const tightScope = createRecipeCallScope({
      maxUpstreamCostUsd: 0.05,
      runner: async (id) => ({
        ingredientId: id,
        provider: RECIPE_INGREDIENTS[id].provider,
        endpoint: RECIPE_INGREDIENTS[id].endpoint,
        usd: RECIPE_INGREDIENTS[id].unitUsd,
        cached: false,
        fetchedAt: '2026-12-20T12:00:00Z',
        value: { ok: true, data: { name: 'Linear' } },
      }),
    });
    await tightScope.callMonid('hunterio_domain_search', { domain: 'linear.app' }, { required: false });
    await tightScope.callMonid('fundable_company', { domain: 'linear.app' }, { required: false });
    assert.ok(tightScope.receipts.some((r) => r.status === 'SKIPPED' && r.source.includes('fundable')));
  });

  it('R44: charges nothing when only the project name and funding are available', async (t) => {
    const body = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R44',
      input: { company_slug: 'ghostprotocol', role_query: 'Rust Engineer' },
      monid: {
        web3_career_company_jobs: { jobs: [] },
        wellfound_company_jobs: { jobs: [] },
        builtin_search_jobs: { jobs: [] },
        surf_project_detail: { name: 'GhostProtocol', slug: 'ghostprotocol', total_raise: 15_000_000 },
      },
    });
    assert.equal(body.charged, false);
    assert.equal(body.verdict, undefined);
  });

  it('R45: refuses HIGH_DRY_POWDER_ACTIVE_LEAD on 3 unbound sector funds or zero verified lead deals', async (t) => {
    const unboundSectorFunds = await runRecipe(t, {
      recipeId: 'R45',
      input: { investor_name: 'Northstar Ventures', stage: 'seed', industry: 'ai_ml' },
      monid: {
        fundmomentum_funds: {
          funds: [
            { fund_name: 'Sequoia AI VI', firm_name: 'Sequoia Capital', size_usd: 900_000_000 },
            { fund_name: 'Benchmark XI', firm_name: 'Benchmark', size_usd: 600_000_000 },
            { fund_name: 'Greylock XVII', firm_name: 'Greylock', size_usd: 1_000_000_000 },
          ],
        },
        fundable_investor_search: { investors: [{ name: 'Other Firm' }] },
        surf_fund_portfolio: {
          investments: [
            { project_name: 'Deal1', is_lead: false },
            { project_name: 'Deal2', is_lead: false },
            { project_name: 'Deal3', is_lead: false },
            { project_name: 'Deal4', is_lead: false },
          ],
        },
        yc_partners: { partners: [{ name: 'Partner A' }] },
      },
    });
    assert.notEqual(unboundSectorFunds.verdict, 'HIGH_DRY_POWDER_ACTIVE_LEAD');
    assert.ok((unboundSectorFunds.limitations as string[]).some((l) => /0\/3.*matched manager/i.test(l)));

    // Even when target manager HAS a matched fresh fund, 0 lead deals blocks HIGH_DRY_POWDER_ACTIVE_LEAD
    const zeroLeads = await runRecipe(t, {
      recipeId: 'R45',
      input: { investor_name: 'Sequoia Capital', stage: 'seed', industry: 'ai_ml' },
      monid: {
        fundmomentum_funds: {
          funds: [{ fund_name: 'Sequoia AI VI', firm_name: 'Sequoia Capital', size_usd: 900_000_000 }],
        },
        fundable_investor_search: { investors: [{ name: 'Sequoia Capital' }] },
        surf_fund_portfolio: { investments: [{ project_name: 'Deal1', is_lead: false }] },
        yc_partners: { partners: [{ name: 'Partner A' }] },
      },
    });
    assert.notEqual(zeroLeads.verdict, 'HIGH_DRY_POWDER_ACTIVE_LEAD');
  });

  it('R47: refuses ALIGNED_MOMENTUM_AND_TVL on market cap alone or misaligned mindshare/TVL observation dates', async (t) => {
    const mcapOnly = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R47',
      input: { protocol: 'hypecoin', x_handle: 'hypecoin' },
      monid: {
        twitter_mindshare: { data: [] },
        twitter_user_sentiment: { data: {} },
        defillama_categories: { categories: { Lending: [] } },
        surf_project_detail: { name: 'HypeCoin', token_info: { market_cap_usd: 900_000_000 } },
      },
    });
    assert.equal(mcapOnly.charged, false);
    assert.equal(mcapOnly.verdict, undefined);

    const dateMismatch = await runRecipe(t, {
      recipeId: 'R47',
      input: { protocol: 'aave', x_handle: 'aave' },
      monid: {
        twitter_mindshare: {
          data: [
            { date: '2026-10-01', value: 0.012 },
            { date: '2026-10-15', value: 0.015 },
          ],
        },
        twitter_user_sentiment: { bullish_pct: 62, bearish_pct: 18 },
        defillama_categories: { categories: { Lending: ['aave'] } },
        surf_project_detail: { name: 'Aave', token_info: { market_cap_usd: 3_000_000_000 } },
      },
      publicFetch: async (url) => {
        if (url.includes('api.llama.fi/tvl/')) {
          return okResponse(url, {
            category: 'Lending',
            tvl: [
              { date: Math.floor(Date.parse('2026-12-10T00:00:00Z') / 1000), totalLiquidityUSD: 17_000_000_000 },
              { date: Math.floor(Date.parse('2026-12-20T00:00:00Z') / 1000), totalLiquidityUSD: 18_000_000_000 },
            ],
          });
        }
        return failResponse(url, 404);
      },
    });
    assert.equal(dateMismatch.verdict, 'LIMITED_EVIDENCE');
    assert.ok((dateMismatch.limitations as string[]).some((l) => /timestamps differ|align observation dates/i.test(l)));
  });

  it('R50: refuses NORMAL_CORRIDOR_OPERATIONS on unusable weather/alerts and excludes unrelated port GDELT news', async (t) => {
    const emptyWeather = await runRecipe(t, {
      expectedStatus: 503, recipeId: 'R50',
      input: { hub_city: 'Savannah', us_state_code: 'GA' },
      monid: {
        open_meteo_forecast: { daily: { time: ['2026-12-21'] } }, // no wind or precip numbers
        accuweather_get_weather: { city: 'Savannah' }, // no condition
        aaa_state_gas_prices: { states: [{ state_code: 'GA', diesel: 3.49, regular: 2.95 }] },
      },
    });
    assert.equal(emptyWeather.charged, false);
    assert.equal(emptyWeather.verdict, undefined);

    const unrelatedPortNews = await runRecipe(t, {
      recipeId: 'R50',
      input: { hub_city: 'Savannah', us_state_code: 'GA', commodity_keyword: 'container port strike' },
      monid: {
        open_meteo_forecast: { daily: { wind_speed_10m_max: [45], precipitation_sum: [30] } }, // risk 18+15+10=43
        accuweather_get_weather: { condition: 'Partly Cloudy', temperature_c: 20 },
        aaa_state_gas_prices: { states: [{ state_code: 'GA', diesel: 4.85, regular: 3.55 }] }, // +10 => 53 (<62)
      },
      publicFetch: async (url) => {
        if (url.includes('api.gdeltproject.org')) {
          return okResponse(url, {
            articles: [
              { title: 'Port of Rotterdam dockworkers strike halts Europe containers', url: 'https://news.example/rotterdam' },
              { title: 'Shanghai port typhoon delays Asia outbound vessels', url: 'https://news.example/shanghai' },
              { title: 'Port of Los Angeles rail congestion intensifies', url: 'https://news.example/la' },
              { title: 'Hamburg terminal strike extends into week two', url: 'https://news.example/hamburg' },
            ],
          });
        }
        return failResponse(url, 404);
      },
    });
    const news = unrelatedPortNews.fuel_tariff_and_news as Record<string, unknown>;
    assert.equal(news.gdelt_disruption_articles, 0, 'unrelated port headlines must not count for Savannah');
    assert.notEqual(unrelatedPortNews.verdict, 'HIGH_DISRUPTION_REROUTE_ALERT');
  });
});
