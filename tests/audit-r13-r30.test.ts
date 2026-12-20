import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPE_INGREDIENTS, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { RECIPES, r13, r14, r15, r16, r17, r18, r19, r20, r21, r22, r23, r24, r25, r26, r27, r28, r29, r30 } from '../src/recipes/index.js';

process.env.LOG_SILENT = '1';
type Sources = Partial<Record<RecipeIngredientId, unknown>>;

async function check(t: TestContext, id: string, input: object, sources: Sources, web?: object, status = 200) {
  const recipe = RECIPES.find(r => r.id === id)!;
  let calls = 0;
  const rt = createAppRuntime({
    configOverrides: {
      htsDbPath: ':memory:', ledgerDbPath: ':memory:',
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
    },
    recipePublicFetcher: async url => {
      if (!web || !/api\.nhtsa\.gov\/recalls|data\.sec\.gov\/submissions/.test(url)) throw Error('offline');
      const bodyText = JSON.stringify(web);
      return { ok: true, status: 200, finalUrl: url, contentType: 'application/json', bodyText,
        truncated: false, bytesRead: bodyText.length, latencyMs: 1 };
    },
    recipeRunner: async key => {
      calls++;
      if (!Object.hasOwn(sources, key)) throw Error('offline');
      const spec = RECIPE_INGREDIENTS[key];
      return { ingredientId: key, provider: spec.provider, endpoint: spec.endpoint, usd: spec.unitUsd,
        cached: false, fetchedAt: new Date().toISOString(), value: sources[key] };
    },
  });
  t.after(() => rt.close());
  const { rawKey } = rt.creditLedger.createAccount({ label: 'audit', initialCredits: 500 });
  const reply = await createHttpApp(rt).request(recipe.routePath, {
    method: 'POST', headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const result = await reply.json() as Record<string, unknown>;
  assert.equal(reply.status, status, JSON.stringify(result).slice(0, 250));
  assert.equal(rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining, 500 - (status === 200 ? recipe.creditsPerCall : 0));
  if (status === 503) assert.equal(result.charged, false);
  if (status === 400) assert.equal(calls, 0);
  return result;
}

test('R13 one-sided rent cannot win', async t => {
  const input = {zpid: '29505949', location: 'Austin, TX', check_in_date: '2030-10-01', check_out_date: '2030-10-04'};
  const sources = {
    zillow_property: {price: 200000, zestimate: 410000, rentZestimate: 3000, bedrooms: 3, bathrooms: 2, livingArea: 1800, streetAddress: '100 Main St'},
    zillow_neighborhood: {typicalHomeValue: 415000, typicalRent: 2750},
    airbnb_search: {results: []},
  };
  await check(t, 'R13', input, sources, undefined, 503);
  const body = r13.outputSchema.parse(await check(t, 'R13', input, {
    ...sources, booking_search: { results: [{ hotel_name: 'Local hotel', price_per_night: 180 }] },
  }));
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  assert.ok(body.ltr_underwriting.net_monthly_cash_flow_usd! > 0);
});

test('R14 an empty jobs page cannot prove contraction', async t => {
  const input = {ticker: 'NVDA', cik: '0001045810', as_of_date: '2026-08-15', company_name: 'NVIDIA'};
  const sources = {
    stockanalysis_stats: {data: {peRatio: 40, revenueGrowth: 65, profitMargin: 52}},
    sec_insider_trading: {trades: [{transaction_date: '2026-08-22 Sale', filing_date: '2026-08-23', insider_name: 'Late Seller', total_amount: '$5,000,000'}]},
    marketbeat_analyst_ratings: {buy: 38, hold: 3, sell: 0},
    finviz_news_sentiment: {articles: [{title: 'Earnings calendar update', sentiment: 'neutral'}]},
    linkedin_jobs: {jobs: []},
  };
  const body = r14.outputSchema.parse(await check(t, 'R14', input, sources));
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

test('R15 a quoted spread alone is not executable', async t => {
  const input = {category: 'economics', query: 'Fed rate cut March'};
  const sources = {
    surf_pm_pairs: {pairs: [{spread_pct: 8, liquidity_usd: 1}]},
    surf_polymarket_smart_money: {markets: [{direction: 'YES'}]},
    blockrun_uma_markets: {markets: [{title: 'No active disputes', disputed: false}]},
  };
  const body = r15.outputSchema.parse(await check(t, 'R15', input, sources));
  assert.equal(body.cross_venue_arbitrage.matched_pairs_count, 0);
  assert.equal(body.cross_venue_arbitrage.best_spread_pct, 8);
  assert.equal(body.cross_venue_arbitrage.net_spread_after_2pct_fee_pct, null);
  const pair = { event: 'Fed rate cut March', condition_id: 'fed-0329', kalshi_ticker: 'FEDMAR',
    polymarket_expiry: '2099-03-31T16:00:00Z', kalshi_expiry: '2099-03-31T16:00:00Z',
    polymarket_rules: 'March Fed decision', kalshi_rules: 'March Fed decision',
    polymarket_depth_usd: 300, kalshi_depth_usd: 200, order_size_usd: 150,
    polymarket_yes: 0.45, kalshi_yes: 0.53, spread_pct: 8 };
  const aligned = { ...sources, surf_pm_pairs: { pairs: [pair] },
    surf_polymarket_smart_money: { markets: [{ condition_id: 'fed-0329', direction: 'YES', wallets: 4 }] } };
  const full = r15.outputSchema.parse(await check(t, 'R15', input, aligned));
  assert.equal(full.verdict, 'ARBITRAGE_AND_SMART_ALIGNED');
  for (const mismatch of [{ kalshi_depth_usd: 1 }, { kalshi_rules: 'Any Fed decision' },
    { kalshi_expiry: '2099-03-30T16:00:00Z' }, { condition_id: 'other-event' },
    { event: 'Unrelated race' }, { polymarket_yes: 0.529 }, { polymarket_depth_usd: 1, kalshi_depth_usd: 1, order_size_usd: undefined }]) {
    const rejected = r15.outputSchema.parse(await check(t, 'R15', input,
      { ...aligned, surf_pm_pairs: { pairs: [{ ...pair, ...mismatch }] } }));
    assert.equal(rejected.cross_venue_arbitrage.net_spread_after_2pct_fee_pct, null);
  }
});

test('R16 different metals cannot be compared', async t => {
  const input = {cn_keyword: '金属水杯', en_keyword: 'metal cup', fx_cny_per_usd: 7};
  const sources = {
    xiaohongshu_search: {notes: [{title: '金属水杯', likes: 800}]},
    alibaba1688_search: {items: [{title: '铝合金水杯 500ml', price: 21, moq: 50}]},
    amazon_search: {organic_results: [{title: 'Titanium cup 500ml', price: 50, rating: 4.5}]},
  };
  const body = r16.outputSchema.parse(await check(t, 'R16', input, sources));
  assert.equal(body.global_retail_gap.retail_to_factory_multiple, null);
  assert.equal(body.global_retail_gap.est_gross_margin_after_35pct_ops_pct, null);
  const filtered = r16.outputSchema.parse(await check(t, 'R16', input, { ...sources, amazon_search: { organic_results: [
    ...sources.amazon_search.organic_results, { title: 'Aluminum 500ml cup', price: 9 }, { title: 'Aluminum 1000ml cup', price: 40 },
  ] } }));
  assert.equal(filtered.global_retail_gap.retail_to_factory_multiple, 3);
});

test('R17 a single video cannot certify authenticity or a missing quote', async t => {
  const input = {handle: 'botcreator'};
  const sources = {
    scrapecreators_tiktok_videos: {aweme_list: [{statistics: {play_count: 80000, digg_count: 0, comment_count: 0}}]},
    tiktok_profile: {followerCount: 250000, heartCount: 500000},
    tiktok_shop_creator: {creator: 'botcreator', products: [{product_id: 'p1', sold_count: 10}]},
  };
  const body = r17.outputSchema.parse(await check(t, 'R17', input, sources));
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  assert.ok(body.commerce_and_pricing.fair_fee_mid_usd! > 0);
  const noShop = r17.outputSchema.parse(await check(t, 'R17', { ...input, quoted_fee_usd: 1500 }, {
    tiktok_profile: sources.tiktok_profile,
    scrapecreators_tiktok_videos: { aweme_list: [75000, 80000, 85000].map(play_count =>
      ({ statistics: { play_count, digg_count: 2500, comment_count: 90 } })) },
  }));
  assert.equal(noShop.verdict, 'FAIR_PRICE_HIGH_AUTHENTICITY');
  assert.equal(noShop.commerce_and_pricing.tiktok_shop_active, null);
});

test('R18 undated funding and anonymous jobs cannot prove buying intent', async t => {
  const input = {domain: 'quietco.example', company_name: 'QuietCo', product_pitch_category: 'security'};
  const sources = {
    dataforseo_domain_tech: {technologies: {analytics: ['GA4']}},
    linkedin_company: {name: 'QuietCo', employee_count: 40},
    fundable_company: {total_funding_usd: 80000000, latest_round: 'Series B'},
    linkedin_jobs: {jobs: [{title: 'Security Engineer 0'}, {title: 'Security Engineer 1'}, {title: 'Security Engineer 2'}, {title: 'Security Engineer 3'}, {title: 'Security Engineer 4'}]},
    g2_profile: {rating: 4.1, review_count: 20},
    similarweb_overview: {monthlyVisits: 50000},
  };
  const body = r18.outputSchema.parse(await check(t, 'R18', input, sources));
  assert.equal(body.account_intelligence.open_jobs_count, 0);
  assert.notEqual(body.verdict, 'HIGH_PRIORITY_BUYING_WINDOW');
});

test('R19 unparsed index and unavailable history cannot certify a clean purchase', async t => {
  const input = {domain: 'cleanbrand.example', asking_price_usd: 8000};
  const sources = {
    ahrefs_domain_rating: {domain_rating: 55, ahrefs_rank: 25000},
    ahrefs_backlinks_stats: {live: 12000, all_time: 14000, live_refdomains: 420, all_time_refdomains: 480},
    similarweb_overview: {monthlyVisits: 85000},
    google_search: {serp_v9_payload: [{weird_field: 'https://cleanbrand.example'}]},
  };
  const body = r19.outputSchema.parse(await check(t, 'R19', input, sources));
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

test('R20 require verified recall totals and VIN-specific clearance', async t => {
  const input = {vin: '5YJ3E1EA5PF512345', asking_price_usd: 22000};
  const sources = {
    carfax_value: {onePrice: 28500, valueBadge: 'GREAT'},
    carfax_history: {accidents: 0, owners: 1, serviceRecords: 8, fleetUse: false},
    edmunds_vehicle: {year: 2023, make: 'Tesla', model: 'Model 3', price: 27800, mileage: 15000},
  };
  const body = r20.outputSchema.parse(await check(t, 'R20', input, sources, {}));
  assert.equal(body.history_and_recalls.nhtsa_recalls_count, null);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  const clear = { Count: 0, results: [] };
  const pending = r20.outputSchema.parse(await check(t, 'R20', input, sources, clear));
  assert.equal(pending.verdict, 'LIMITED_EVIDENCE');
  const verified = { ...sources, carfax_history: { ...sources.carfax_history, openRecalls: 0 } };
  const buy = r20.outputSchema.parse(await check(t, 'R20', input, verified, clear));
  assert.equal(buy.verdict, 'BUY_GOOD_DEAL');
  const wrongModel = r20.outputSchema.parse(await check(t, 'R20', { ...input, model: 'Model Y' }, verified, clear));
  assert.equal(wrongModel.verdict, 'LIMITED_EVIDENCE');
  for (const malformed of [{ Count: 1, results: [] }, { Count: 1, results: [{ Make: 'Toyota', Model: 'Camry', ModelYear: 2023 }] }]) {
    const bad = r20.outputSchema.parse(await check(t, 'R20', input, verified, malformed));
    assert.equal(bad.history_and_recalls.nhtsa_recalls_count, null);
  }
});

test('R21 exclude out-of-area commercial leases and unpriced recommendations', async t => {
  const input = {city_state: 'Austin, TX', state_code: 'TX', retail_category: 'specialty coffee', sqft: 1800};
  const sources = {
    crexi_search: {results: [{city: 'El Paso', state: 'TX', area_sqft: 2100, in_opportunity_zone: true}]},
    census_query: {raw_data: [{median_household_income: 94500, total_population: 974447}]},
    zillow_neighborhood: {typicalHomeValue: 485000, typicalRent: 2350, oneYearChange: 0.032},
  };
  const body = r21.outputSchema.parse(await check(t, 'R21', input, sources));
  assert.equal(body.commercial_comps.crexi_listings_sampled, 0);
  const lease = { city: 'Austin', state: 'TX', area_sqft: 1800, property_type: 'Retail', transaction_type: 'lease', annual_rent_usd: 72000 };
  const good = r21.outputSchema.parse(await check(t, 'R21', { ...input, annual_rent_usd: 66000 }, { ...sources,
    crexi_search: { results: [lease, { ...lease, property_type: 'Office' }, { ...lease, transaction_type: 'sale' }] } }));
  assert.equal(good.commercial_comps.crexi_listings_sampled, 1);
  assert.equal(good.commercial_comps.median_rent_per_sqft_yr, 40);
  assert.equal(good.verdict, 'STRONG_SITE');
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

test('R22 compare base with Levels base independently of H-1B availability', async t => {
  const input = {company_slug: 'acme', company_name: 'Acme', job_family_slug: 'software-engineer', offer_base_usd: 50000};
  const sources = {
    levels_company: {name: 'Acme', vesting: '25/25/25/25'},
    levels_salary_data: {levels: [{medianTotalComp: 240000, medianBase: 175000}]},
    indeed_company_reviews: {reviews: [{rating: 4.2, text: 'Solid engineering'}]},
  };
  const body = r22.outputSchema.parse(await check(t, 'R22', input, sources));
  assert.equal(body.verdict, 'UNDERPAID_NEGOTIATE_UP');
  const other = r22.outputSchema.parse(await check(t, 'R22', input, { ...sources,
    levels_salary_data: { levels: [{ job_family_slug: 'manager', medianBase: 50000 }] },
    levels_h1b_salaries: { records: [{ company: 'Acme', job_title: 'Accountant', wage: 51000 }] } }));
  assert.equal(other.verdict, 'LIMITED_EVIDENCE');
});

test('R23 apply SLA bounds before any rounding', async t => {
  const input = {workload: 'coding', max_blended_usd_per_1m: 5, min_tokens_per_sec: 50, min_quality_score: 70};
  const sources = {
    aa_llm_leaderboard: {models: [{name: 'UltraFastTiny', provider: 'FastCo', intelligence_index: 58, coding_index: 52, input_price: 0.2, output_price: 0.4, tokens_per_second: 220, ttft_seconds: 0.2}, {name: 'DeepCoderPro', provider: 'CodeCo', intelligence_index: 88, coding_index: 94, input_price: 5.004, output_price: 5.004, tokens_per_second: 75, ttft_seconds: 0.9}]},
    lmarena_coding_models: {models: [{name: 'DeepCoderPro', elo: 1420}, {name: 'UltraFastTiny', elo: 1120}]},
  };
  const body = r23.outputSchema.parse(await check(t, 'R23', input, sources));
  assert.equal(body.verdict, 'NO_MODEL_MEETS_SLA');
  const allowed = r23.outputSchema.parse(await check(t, 'R23', { ...input, max_blended_usd_per_1m: 5.01, monthly_tokens_millions: 100 }, sources));
  assert.equal(allowed.recommended_primary?.est_monthly_spend_usd, 500.4);
  const withTask = r23.outputSchema.parse(await check(t, 'R23', { ...input, max_blended_usd_per_1m: 6, include_cost_per_task: true },
    { ...sources, aa_cost_per_task: { tasks: [{ model: 'DeepCoderPro', cost_usd: 0.235 }] } }));
  assert.equal(withTask.recommended_primary?.cost_per_task_usd, 0.235);
  await check(t, 'R23', input, { ...sources, lmarena_coding_models: { models: [{ name: 'Other', elo: 1300 }] } }, undefined, 503);
  const stale = r23.outputSchema.parse(await check(t, 'R23', input, { ...sources, aa_llm_leaderboard: {
    models: sources.aa_llm_leaderboard.models.map(row => ({ ...row, price_blended: Math.round(row.input_price) })),
  } }));
  assert.equal(stale.verdict, 'NO_MODEL_MEETS_SLA');
});

test('R24 exclude transactions by other issuers and undisclosed trades', async t => {
  const input = {ticker: 'NVDA', chamber: 'house', issuer_cik: '0001045810'};
  const sources = {
    sec_13d_filings: {filings: [{ticker: 'NVDA', filer: 'Elliott Investment Management'}]},
    sec_insider_trading: {transactions: [{type: 'P', value: 1500000, ticker: 'AAPL'}, {type: 'P', value: 850000, ticker: 'AAPL'}, {type: 'S', value: 400000, ticker: 'AAPL'}]},
    congress_trades: {trades: [{type: 'Purchase', politician: 'Rep. Jane Doe', ticker: 'AAPL'}, {type: 'Purchase', politician: 'Rep. John Smith', ticker: 'AAPL'}]},
    marketbeat_analyst_ratings: {consensus: 'Moderate Buy', priceTarget: 165},
  };
  const body = r24.outputSchema.parse(await check(t, 'R24', input, sources));
  assert.equal(body.insider_and_institution.insider_buys, 0);
  assert.equal(body.congress_flow.purchases, 0);
  assert.equal(body.activist_13d.matched_filings, 0);
  const matched = { ...sources, sec_13d_filings: { filings: [{ ticker: 'NVDA', filing_date: '2025-01-08' }] },
    sec_insider_trading: { transactions: [{ type: 'P', issuer_cik: '1045810', filing_date: '2025-01-02' }, { type: 'P', ticker: 'AAPL', filing_date: '2025-01-02' }] },
    congress_trades: { trades: [{ type: 'Purchase', ticker: 'NVDA', disclosure_date: '2025-01-03' }, { type: 'Purchase', ticker: 'AAPL', disclosure_date: '2025-01-03' }] } };
  const aligned = r24.outputSchema.parse(await check(t, 'R24', { ...input, as_of_date: '2025-02-01' }, matched));
  assert.equal(aligned.insider_and_institution.insider_buys, 1);
  assert.equal(aligned.congress_flow.purchases, 1);
  assert.equal(aligned.verdict, 'TRIPLE_SMART_MONEY_CONVERGENCE');
});

test('R25 annualize 30-day holder distributions without treating protocol revenue as yield', async t => {
  const input = {protocol: 'feekeep', token_symbol: 'KEEP'};
  const sources = {
    surf_project_detail: {name: 'FeeKeep', market_cap_usd: 100000000, fdv_usd: 120000000, tvl_usd: 500000000},
    surf_defi_metrics: {revenue_30d_usd: 5000000, holder_revenue_30d_usd: 30000},
    defillama_emissions: {protocols: [{name: 'FeeKeep', unlocked_pct: 80}]},
  };
  const body = r25.outputSchema.parse(await check(t, 'R25', input, sources));
  assert.equal(body.fundamentals.real_yield_revenue_to_mcap_pct, 0.365);
  const noShare = r25.outputSchema.parse(await check(t, 'R25', input, { ...sources, surf_defi_metrics: { revenue_30d_usd: 5000000 } }));
  assert.equal(noShare.fundamentals.real_yield_revenue_to_mcap_pct, null);
});

test('R26 titles without independent review volume cannot verify a vendor', async t => {
  const input = {clutch_slug: 'simform', domain: 'simform.com', quoted_hourly_rate_usd: 85};
  const sources = {
    clutch_company_profile: {name: 'Simform', rating: 4.8, hourly_rate: '$50 - $99 / hr', min_project_size: '$25,000+', employees: '1,000 - 9,999', year_founded: 2010},
    clutch_company_reviews: {reviews: [{rating: 4.9, title: 'Great'}, {rating: 4.8, title: 'Great'}, {rating: 4.7, title: 'Great'}]},
    trustpilot_review_summary: {trustScore: 4.4},
    ahrefs_domain_rating: {domain_rating: {domain_rating: 68}},
  };
  const body = r26.outputSchema.parse(await check(t, 'R26', input, sources));
  assert.notEqual(body.verdict, 'VERIFIED_CREDIBLE_AGENCY');
  assert.equal(body.clutch_signals.reviews_sampled, 0);
  const good = r26.outputSchema.parse(await check(t, 'R26', input, { ...sources,
    clutch_company_reviews: { agency: 'Simform', reviews: ['Shipped on time', 'Strong support', 'Reliable planning', 'Shipped on time']
      .map(text => ({ text, date: '2025-01-01' })) },
    trustpilot_review_summary: { trustScore: 4.4, numberOfReviews: 88 } }));
  assert.equal(good.clutch_signals.reviews_sampled, 3);
  assert.equal(good.verdict, 'VERIFIED_CREDIBLE_AGENCY');
});

test('R27 answerless engines cannot bill or contribute mentions', async t => {
  const input = {prompt: 'best cloud data warehouse', brand: 'Snowflake', brand_domain: 'snowflake.com', competitors: ['Databricks']};
  const sources = {
    chatgpt_ask: {query: 'Snowflake data warehouse'},
    gemini_ask: {query: 'Snowflake data warehouse'},
    google_ai_mode: {query: 'Snowflake data warehouse'},
    bing_ai_mode: {query: 'Snowflake data warehouse'},
    google_ai_overview: {query: 'Snowflake data warehouse'},
  };
  await check(t, 'R27', input, sources, undefined, 503);
  await check(t, 'R27', { ...input, include_google_aio: false }, sources, undefined, 400);
  const real = r27.outputSchema.parse(await check(t, 'R27', input, { ...sources,
    chatgpt_ask: { text: 'Snowflake is a good choice.' }, gemini_ask: { text: 'Databricks is a good choice.' },
    bing_ai_mode: { answer: 'Databricks has strong support.' }, google_ai_overview: { text: 'Try Databricks.' } }));
  assert.equal(real.share_of_voice.engines_checked, 4);
  assert.equal(real.share_of_voice.engines_mentioning_brand, 1);
});

test('R28 duplicates do not increase momentum', async t => {
  const input = {domain: 'supabase.com', company_name: 'Supabase', yc_slug: 'supabase'};
  const sources = {
    velabreakout_company: {summary: 'Top-decile developer traction across GitHub & web traffic', signals: [{growth_ratio: 1.45, peer_percentile: 94}, {growth_ratio: 1.45, peer_percentile: 94}]},
    similarweb_overview: {monthlyVisits: 4800000},
    linkedin_jobs: {jobs: [{title: 'Staff Software Engineer'}, {title: 'Backend Engineer'}, {title: 'ML Infra Engineer'}, {title: 'Platform Engineer'}]},
    yc_company: {batch: 'S20', team_size: 120},
    fundable_company: {total_funding_usd: 196000000, latest_stage: 'Series C'},
  };
  const body = r28.outputSchema.parse(await check(t, 'R28', input, sources));
  assert.notEqual(body.verdict, 'CONFIRMED_BREAKOUT_MOMENTUM');
  const single = r28.outputSchema.parse(await check(t, 'R28', input, { ...sources, velabreakout_company: {
    ...sources.velabreakout_company, signals: sources.velabreakout_company.signals.slice(0, 1) } }));
  assert.equal(body.breakout_score_0_to_100, single.breakout_score_0_to_100);
  const growth = r28.outputSchema.parse(await check(t, 'R28', input, { ...sources, velabreakout_company: {
    signals: [{ metric: 'web', window: '30d', growth_ratio: 1.45 }, { metric: 'users', window: '30d', growth_ratio: 1.25 }] } }));
  assert.equal(growth.verdict, 'CONFIRMED_BREAKOUT_MOMENTUM');
});

test('R29 only issuer-matched S-1 and F-1 series filings count', async t => {
  const input = {company_name: 'PrivateBuzzCo', domain: 'privatebuzz.example', sec_cik: '0001234567'};
  const sources = {
    stockanalysis_ipo_calendar: {ipos: [{company: 'TotallyDifferentCorp', ticker: 'TDC'}]},
    similarweb_overview: {monthlyVisits: 50000000},
    indeed_company_reviews: {reviews: [{rating: 4.6, text: 'Great culture'}]},
  };
  const body = r29.outputSchema.parse(await check(t, 'R29', input, sources, {filings: {recent: {form: ['S-11'], filingDate: ['2026-11-30']}}}));
  assert.equal(body.ipo_filing_status.edgar_s1_filings_count, 0);
  const filing = { cik: 1234567, name: input.company_name, filings: { recent: {
    form: ['S-1/A', 'F-1', 'S-11', 'F-10'], filingDate: Array(4).fill('2025-03-12') } } };
  const valid = r29.outputSchema.parse(await check(t, 'R29', input, sources, filing));
  assert.equal(valid.ipo_filing_status.edgar_s1_filings_count, 2);
  const other = r29.outputSchema.parse(await check(t, 'R29', input, sources, { ...filing, cik: 1234568 }));
  assert.equal(other.ipo_filing_status.edgar_s1_filings_count, 0);
});

test('R30 exclude out-of-town listings from city rent burden', async t => {
  const input = {city_state: 'Raleigh, NC', state_code: 'NC', household_income_usd: 135000};
  const sources = {
    zillow_neighborhood: {typicalHomeValue: 440000, typicalRent: 2100},
    homes_for_rent: {listings: [{city: 'Charlotte', state: 'NC', price: 6000}]},
    census_query: {raw_data: [{median_household_income: 88000}]},
    aaa_gas_metro: {metros: [{metro: 'Charlotte-Gastonia-Concord', regular: 3.19}, {metro: 'Asheville', regular: 3.31}]},
  };
  const body = r30.outputSchema.parse(await check(t, 'R30', input, sources));
  assert.equal(body.housing_market.homes_rental_listings_sampled, 0);
  assert.equal(body.housing_market.rent_to_income_burden_pct, 18.67);
  const rental = { city: 'Raleigh', state: 'NC', property_type: 'house', monthly_rent: 1800, listed_at: new Date().toISOString() };
  const local = r30.outputSchema.parse(await check(t, 'R30', { ...input, property_type: 'houses' },
    { ...sources, homes_for_rent: { listings: [rental, { ...rental, state: 'TX' }, { ...rental, property_type: 'condo' },
      { ...rental, listed_at: '2018-03-01' }, { ...rental, rent_period: 'weekly' }] } }));
  assert.equal(local.housing_market.homes_rental_listings_sampled, 1);
  assert.equal(local.housing_market.homes_median_rent_usd, 1800);
});
