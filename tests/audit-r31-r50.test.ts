import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import dns from 'node:dns/promises';
import { syncBuiltinESMExports } from 'node:module';
import { RECIPE_INGREDIENTS, type IngredientParams, type RecipeIngredientId } from '../src/core/monid-recipes.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';

process.env.LOG_SILENT = '1';

async function run(t: TestContext, id: string, input: Record<string, unknown>,
  feeds: Partial<Record<RecipeIngredientId, unknown>>, web?: (url: string) => unknown) {
  const recipe = RECIPES.find((r) => r.id === id)!;
  const sent = new Map<string, IngredientParams>();
  const runtime = createAppRuntime({
    configOverrides: { htsDbPath: ':memory:', ledgerDbPath: ':memory:' },
    recipeRunner: async (key, params) => {
      sent.set(key, params);
      const spec = RECIPE_INGREDIENTS[key];
      const feed = feeds[key];
      const value = typeof feed === 'function' ? feed(params) : feed;
      if (value === undefined) throw Error('offline');
      return { ingredientId: key, provider: spec.provider, endpoint: spec.endpoint, route: 'lockedRoute' in spec ? spec.lockedRoute : undefined,
        cached: false, fetchedAt: new Date().toISOString(), usd: spec.unitUsd, value };
    },
    recipePublicFetcher: async (url) => {
      const value = web?.(url);
      if (value === undefined) throw Error('offline');
      const bodyText = JSON.stringify(value);
      return { ok: true, status: 200, finalUrl: url, bodyText, contentType: 'application/json',
        truncated: false, bytesRead: Buffer.byteLength(bodyText), latencyMs: 1 };
    },
  });
  t.after(() => runtime.close());
  const { output } = await recipe.execute(runtime, recipe.inputSchema.parse(input));
  return { body: recipe.outputSchema.parse(output), sent };
}

it('R31 requires comparable US price evidence before computing actual arbitrage', async (t) => {
  const { body } = await run(t, 'R31', { cn_keyword: '硅胶防滑垫', en_keyword: 'silicone grip pad', target_us_retail_usd: 34.99 }, {
    douyin_live_product_search: { data: [{ price_cny: 19, sales: 12000 }] },
    alibaba1688_search: { data: [{ price_min: 35 }] },
    google_trends_interest: { data: [{ value: 40 }, { value: 90 }] }, amazon_search: { organic_results: [{ asin: 'B000123456' }] },
  });
  assert.equal(body.factory_and_margin.estimated_gross_multiple, null);
  assert.equal(body.factory_and_margin.estimated_unit_margin_pct, null);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

it('R32 excludes unrelated sponsorships and tiny samples from intent rates', async (t) => {
  const { body } = await run(t, 'R32', { category_query: 'best standing desk review', brand_name: 'FlexiSpot' }, {
    youtube_search: { video_results: [{ id: 'abc123def45', title: 'Top VPN reviews' }] },
    youtube_transcript: { transcript: [{ text: 'Today video is sponsored by NordVPN.' }] },
    youtube_comments: { comments: [{ text: 'Where can I buy this plan?' }] },
    dataforseo_youtube_comments: { items: [{ comment: 'Where can I buy this plan?' }] },
  });
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  assert.equal(body.audience_response.buyer_intent_rate_pct, null);
});

it('R33 checks the US ASIN route and separates accessories and unverified sellers', async (t) => {
  const { body, sent } = await run(t, 'R33', { brand_name: 'Stanley', product_query: 'Stanley Quencher 40oz', asin: 'B000123456', map_price_usd: 45 }, {
    channel3_brands_search: { brands: [{ name: 'Stanley', id: 'br_stanley' }] },
    amazon_offers: { offers: [{ asin: 'B000123456', price: 26 }] },
    ebay_search: { results: [{ title: 'Stanley Quencher 40oz', price: 49 }] },
    alibaba1688_search: { data: [{ price_min: 50 }] },
    walmart_search: { results: [{ title: 'Stanley Quencher 40oz replacement lid only', price: 5 }] },
    google_shopping: { shopping_results: [{ title: 'Stanley Quencher 30oz', price: 28 }] },
  });
  assert.equal(sent.get('amazon_offers')?.region, 'amazon.com');
  assert.equal(body.leak_metrics.worst_undercut_price_usd, 26);
  assert.equal(body.leak_metrics.total_map_violations, 1);
  assert.notEqual(body.verdict, 'UNAUTHORIZED_UNDERCUT_DETECTED');
});

it('R34 matches whole hashtags and preserves missing engagement', async (t) => {
  const { body } = await run(t, 'R34', { hashtag: 'ledfacemask', product_keyword: 'led face mask' }, {
    tiktok_hashtag_posts: { items: [{ stats: { playCount: 800000 } }] },
    tiktok_trending_hashtags: { results: [{ hashtag_name: 'ledfacemaskcase', rank: 1 }] },
    google_trends_interest: { data: [{ value: 30 }, { value: 65 }] },
  });
  assert.equal(body.tiktok_velocity.trending_board_rank, null);
  assert.equal(body.tiktok_velocity.median_engagement_rate_pct, null);
});

it('R35 binds price, sales and reviews to the inspected SKU', async (t) => {
  const product_id = '65a1b2c3d4e5f6a7b8c9d0e1';
  const other = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const { body } = await run(t, 'R35', { keyword: '防晒霜', product_id }, {
    xiaohongshu_search: { data: [{ like_count: 200 }] },
    xiaohongshu_product_search: { data: [{ product_id: other, price_cny: 59, sales: 1 }] },
    xiaohongshu_product_detail: { data: { product_id, price_cny: 89 } },
    xiaohongshu_reviews: { data: [{ product_id: other, rating: 5 }] },
    taobao_search: { data: [{ price_cny: 89 }] }, google_search: { organic_results: [{ title: '防晒霜', position: 1 }] },
  });
  assert.equal(body.xhs_store_and_reviews.inspected_sold_count, null);
  assert.equal(body.xhs_store_and_reviews.xhs_median_price_cny, 89);
  assert.equal(body.xhs_store_and_reviews.reviews_sampled, 0);
  assert.notEqual(body.verdict, 'ORGANIC_HIGH_CONVERSION');
});

it('R36 excludes cross-brand ads and counts unique creatives per platform', async (t) => {
  const ad = { id: 'dup', active: true, brand: 'Allbirds', landing_url: 'https://allbirds.com/shoes' };
  const { body } = await run(t, 'R36', { domain: 'allbirds.com', brand_name: 'Allbirds' }, {
    similarweb_overview: { monthlyVisits: 2850000 }, dataforseo_domain_tech: { technologies: { ecommerce: ['Shopify'] } },
    facebook_ads: { results: [ad, ad, ad, ad] }, google_ads_company: { ads: [{ ...ad, brand: 'OtherCo' }] },
    tiktok_ads: { ads: [{ ...ad, landing_url: 'https://other.example' }] },
    trustpilot_review_summary: { trustScore: 4.5, numberOfReviews: 640 },
  });
  assert.equal(body.traffic_and_ads.meta_active_ads, 1);
  assert.equal(body.traffic_and_ads.total_active_ad_channels, 1);
  assert.notEqual(body.verdict, 'SCALING_OMNICHANNEL_WINNER');
});

it('R37 selects the named product independently of search order', async (t) => {
  const results = [{ name: 'Other', rating: 2.1, review_count: 600 }, { name: 'OpaqueERP', rating: 4.9, review_count: 500 }];
  const { body } = await run(t, 'R37', { product_name: 'OpaqueERP' }, {
    g2_search_software: { results }, capterra_search_software: { results },
    reddit_search: { posts: [{ title: 'Moving off OpaqueERP?' }] },
    g2_alternatives: { alternatives: [{ name: 'AltERP', rating: 4.4 }] },
  });
  assert.equal(body.incumbent_baseline.g2_rating, 4.9);
  assert.equal(body.incumbent_baseline.capterra_avg_rating, 4.9);
});

it('R38 binds exporter first and then checks for independent manufacturing evidence', async (t) => {
  const supplier_name = 'Shenzhen Anker Manufacturing Co., Ltd.';
  const input = { supplier_name, product_keyword_cn: '氮化镓充电器' };
  const feeds = { tendata_row_count: { total: 120, exporter: supplier_name },
    alibaba1688_search: { data: [{ price_min: 38 }] }, linkedin_company: { name: supplier_name, staffCount: 320 } };
  const other = await run(t, 'R38', input, { ...feeds, tendata_company_list: { items: [{ company_name: 'Other Logistics' }] } });
  assert.equal(other.body.customs_and_identity.tendata_entity_matches, 0);
  assert.equal(other.body.customs_and_identity.customs_export_rows_12m, null);
  const linked = { ...feeds, tendata_company_list: { items: [{ company_name: supplier_name }] } };
  assert.notEqual((await run(t, 'R38', input, linked)).body.verdict, 'VERIFIED_EXPORT_FACTORY');
  const factory = await run(t, 'R38', input, { ...linked, alibaba1688_search: { data: [{ manufacturer_name: supplier_name, price_min: 38 }] } });
  assert.equal(factory.body.verdict, 'VERIFIED_EXPORT_FACTORY');
});

it('R39 normalizes totals by actual nights and matches room, tax and refund terms', async (t) => {
  const input = { destination_or_hotel: 'Austin TX', check_in: '2027-02-10', check_out: '2027-02-13' };
  const room = { name: 'Hotel A', room_type: 'Deluxe', adults: 2, taxes_included: true, refundable: true };
  const feeds = { serpapi_google_hotels: { properties: [{ ...room, rate_per_night: { extracted_lowest: 200 } }] },
    booking_search: { results: [{ ...room, total_price: 600 }] }, airbnb_search: { results: [] } };
  const { body } = await run(t, 'R39', input, feeds);
  assert.equal(body.ota_parity.booking_median_nightly_usd, 200);
  assert.equal(body.ota_parity.max_channel_spread_pct, 0);
  assert.equal(body.verdict, 'BALANCED_OTA_PARITY');
  const other = await run(t, 'R39', input, { ...feeds,
    booking_search: { results: [{ ...room, room_type: 'Suite', total_price: 750 }] } });
  assert.equal(other.body.ota_parity.max_channel_spread_pct, null);
  assert.equal(other.body.verdict, 'LIMITED_EVIDENCE');
});

it('R40 keeps failed per-keyword AI checks unknown', async (t) => {
  const keyword = 'issue tracking software';
  const { body } = await run(t, 'R40', { domain: 'linear.app', keywords: [keyword, 'workflow'] }, {
    google_ai_overview: (params: IngredientParams) => params.q === 'workflow' ? { text: 'Workflow overview' } : undefined,
    ahrefs_keywords_overview: { keywords: [{ keyword, volume: 8400, difficulty: 32, cpc: 14.5 }] },
    ahrefs_domain_rating: { domain_rating: { domain_rating: 64 } },
    google_trends_interest: { data: [{ value: 35 }, { value: 94 }] },
  });
  assert.equal(body.domain_authority.primary_keyword_ai_overview_present, null);
  assert.equal(body.keyword_blueprint[0].ai_cannibalization_risk, null);
  assert.equal(body.keyword_blueprint[0].winnable_for_domain, null);
  assert.notEqual(body.verdict, 'HIGH_MOAT_WINNABLE_GAP');
});

it('R41 excludes missing and mismatched addresses despite valid MX and prioritizes LinkedPulse', async (t) => {
  t.mock.method(dns, 'resolveMx', async () => [{ priority: 5, exchange: 'mx.example' }]);
  t.mock.method(dns, 'resolveTxt', async () => [['v=spf1 -all']]);
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const input = { domain: 'linear.app', department: 'executive', linkedin_profile_url: 'https://www.linkedin.com/in/test' };
  const feeds = {
    hunterio_domain_search: { data: { domain: 'linear.app', pattern: '{first}', accept_all: false,
      emails: [{ first_name: 'A' }, { first_name: 'B' }, { value: 'A@linear.app', department: 'support', verification_status: 'valid' }] } },
    apollo_org_enrich: { organization: { name: 'Linear', estimated_num_employees: 85, total_funding: 52000000, latest_funding_stage: 'Series B' } },
    linkedpulse_activity_check: { active: true, days_since_last_post: 12 },
  };
  const { body, sent } = await run(t, 'R41', input, feeds);
  assert.equal(body.mail_and_contacts.dns_has_mx, true);
  assert.equal(body.mail_and_contacts.valid_verified_count, 0);
  assert.equal(body.mail_and_contacts.top_contacts.length, 0);
  assert.ok(body.reachability_score_0_to_100 < 68);
  assert.ok(sent.has('linkedpulse_activity_check') && !sent.has('fundable_company'));
  assert.equal(body.org_and_activity.total_funding_usd, 52000000);
  const good = await run(t, 'R41', input, { ...feeds, hunterio_domain_search: { data: {
    domain: 'linear.app', accept_all: false, emails: [{ value: 'a@linear.app', department: 'executive', verification_status: 'verified' }],
  } } });
  assert.equal(good.body.verdict, 'HIGH_REACHABILITY_DECISION_READY');
});

it('R42 distinguishes malformed official replies from a successful empty recall search', async (t) => {
  const citation = '16 C.F.R. 1213';
  const input = { citations: [citation], product_or_topic: 'bunk bed guardrail', agency_focus: 'cpsc' };
  const feeds = { vaquill_us_statutes: { results: [{ citation, title: 'Bunk Beds', status: 'IN_FORCE' }] },
    exa_search: { results: [{ title: 'CPSC guidance', url: 'https://cpsc.gov/guidance' }] } };
  const { body } = await run(t, 'R42', input, feeds, () => ({}));
  assert.equal(body.enforcement_and_recalls.cpsc_recalls_found, null);
  assert.notEqual(body.verdict, 'STATUTES_VERIFIED_CLEAN_RECALLS');
  const clean = await run(t, 'R42', input, feeds, () => []);
  assert.equal(clean.body.enforcement_and_recalls.cpsc_recalls_found, 0);
  assert.equal(clean.body.verdict, 'STATUTES_VERIFIED_CLEAN_RECALLS');
});

it('R43 requires business and location evidence independent of site visits', async (t) => {
  const input = { business_name: 'Empty Office LLC', primary_line: '100 Market St', city: 'San Francisco', state: 'CA',
    zip_code: '94105', domain: 'emptyoffice.example' };
  const feeds = { lob_address_verify: { deliverability: 'deliverable', primary_line: '100 MARKET ST',
    deliverability_analysis: { dpv_cmra: 'N', dpv_vacant: 'N' }, components: { address_type: 'commercial' } },
    similarweb_overview: { monthlyVisits: 2000 } };
  const { body } = await run(t, 'R43', input, feeds);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  const matched = await run(t, 'R43', input, { ...feeds, google_maps_reviews: { name: input.business_name,
    address: '100 Market St, San Francisco, CA 94105', reviews: [{ rating: 5, text: 'Great store' }] } });
  assert.equal(matched.body.verdict, 'VERIFIED_PHYSICAL_MERCHANT');
});

it('R44 keeps market pay out of the target employer salary sample', async (t) => {
  const { body } = await run(t, 'R44', { company_slug: 'coinbase', role_query: 'Rust Engineer' }, {
    web3_career_company_jobs: { jobs: [{ job_id: '1', title: 'Rust Engineer', company: 'Coinbase' }] },
    wellfound_company_jobs: { jobs: [{ title: 'Rust Engineer', company: 'Coinbase' }] },
    builtin_search_jobs: { jobs: [{ title: 'Rust Engineer', company: 'OtherCo', salary_min: 195000, salary_max: 250000 }] },
    surf_project_detail: { name: 'Coinbase', funding_total_usd: 49000000 },
  });
  assert.equal(body.hiring_and_comp.median_salary_usd, null);
  assert.equal(body.hiring_and_comp.benchmark_median_salary_usd, 222500);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

it('R45 refuses to infer dry powder from a Form D count and one lead deal', async (t) => {
  const investor_name = 'Northstar Ventures';
  const input = { investor_name, stage: 'seed', industry: 'ai_ml' };
  const feeds = { fundable_investor_search: { investors: [{ name: investor_name }] },
    yc_partners: { partners: [{ name: 'Example Partner' }] }, fundmomentum_funds: { funds: [{ firm_name: 'Benchmark', size_usd: 600000000 }] },
    surf_fund_portfolio: { investments: [{ project_name: 'Deal1', investor_name, is_lead: true }] } };
  const { body } = await run(t, 'R45', input, feeds, () => ({ hits: { total: { value: 1 } } }));
  assert.notEqual(body.verdict, 'HIGH_DRY_POWDER_ACTIVE_LEAD');
  assert.equal(body.dry_powder_and_activity.remaining_capital_usd, null);
  const funded = await run(t, 'R45', input, { ...feeds, fundmomentum_funds: { funds: [{
    firm_name: investor_name, fund_name: 'Northstar I', raised_usd: 100000000, deployed_usd: 20000000,
  }] } });
  assert.equal(funded.body.dry_powder_and_activity.remaining_capital_usd, 80000000);
  assert.equal(funded.body.verdict, 'HIGH_DRY_POWDER_ACTIVE_LEAD');
});

it('R46 withholds unquoted lease deltas and unavailable recall counts', async (t) => {
  const { body } = await run(t, 'R46', { vin: '5YJ3E1EA5PF512345', state_code: 'CA', zip: '94107', powertrain: 'ev' }, {
    carfax_estimated_payment: { monthly_payment: 690 }, aaa_state_price_details: { regular: 4.85 },
    carfax_value: { carfaxValue: 38000 }, edmunds_vehicle: { price: 38000, make: 'Tesla', model: 'Model 3', year: 2024 },
    aaa_ev_charging_prices: { data: { ev_data: [{ LOCATION_STATE: 'CA', ev_costperkwh: 0.44 }] } },
  });
  assert.equal(body.pricing_and_energy.nhtsa_recalls_count, null);
  assert.equal(body.tco_36m_comparison.buy_minus_lease_delta_usd, null);
  assert.equal(body.tco_36m_comparison.lease_36m_net_cost_usd, null);
  assert.ok(body.decision_boundaries.breakeven_monthly_lease_usd > 0);
  assert.equal(body.stress_scenarios, undefined);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
});

it('R47 distinguishes weekly fees and requires aligned time series for co-movement', async (t) => {
  const input = { protocol: 'hypecoin', x_handle: 'hypecoin' };
  const feeds = { twitter_mindshare: { data: [{ mindshare_pct: 0.1 }] },
    defillama_categories: { categories: { Lending: ['hypecoin'] } }, twitter_user_sentiment: { bullish_pct: 60, bearish_pct: 15 },
    surf_project_detail: { name: 'HypeCoin', token_info: { market_cap_usd: 900000000 } } };
  const { body } = await run(t, 'R47', input, feeds, (url) => url.includes('/fees/') ? { total7d: 140000 } : undefined);
  assert.equal(body.onchain_fundamentals.fees_24h_usd, null);
  assert.equal(body.onchain_fundamentals.fees_7d_usd, 140000);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  const daily = [0, 7].map((day) => ({ date: Date.UTC(2026, 11, 1 + day) / 1000, totalLiquidityUSD: 100000000 + day * 1000000 }));
  const matched = await run(t, 'R47', input, { ...feeds, twitter_mindshare: {
    data: [{ date: '2026-12-01', value: 0.05 }, { date: '2026-12-08', value: 0.055 }],
  } }, (url) => url.includes('/tvl/') ? { tvl: daily } : undefined);
  assert.equal(matched.body.verdict, 'ALIGNED_MOMENTUM_AND_TVL');
  assert.equal(matched.body.narrative_signals.mindshare_30d_change_pct, null);
});

it('R48 marks incomplete dependency checks separately from negative results', async (t) => {
  const feeds = { dataforseo_domain_tech: { technologies: { web_servers: ['Nginx'] } },
    strale_ssl_check: { valid: true, days_remaining: 90, issuer: 'DigiCert' },
    strale_dns_lookup: { records: { A: ['93.184.216.34'] } } };
  const input = { domain: 'example.org', npm_packages: ['example@1.2.3'] };
  const { body } = await run(t, 'R48', input, feeds);
  assert.deepEqual(body.supply_chain_advisories.packages_checked, []);
  assert.equal(body.supply_chain_advisories.osv_advisories_found, null);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  const complete = await run(t, 'R48', input, feeds, () => ({ advisoryKeys: [] }));
  assert.deepEqual(complete.body.supply_chain_advisories.packages_checked, input.npm_packages);
  assert.equal(complete.body.supply_chain_advisories.osv_advisories_found, 0);
});

it('R49 reports reach without sponsor fit or spend guidance for missing content', async (t) => {
  const { body } = await run(t, 'R49', { creator_name: 'Lenny Rachitsky', handle: 'lennyspodcast', newsletter_or_site_domain: 'lennysnewsletter.com' }, {
    exa_search: { results: [{ text: 'Lenny Podcast newsletter covers product management.' }] },
    scrapecreators_social_profiles: { followerCount: 150000 }, similarweb_overview: { visits: 240000 },
  });
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  assert.equal(body.fit_score_0_to_100, null);
  assert.equal(body.reach_and_sponsorship.social_followers, 150000);
  assert.equal(body.decision_boundaries, undefined);
});

it('R50 distinguishes missing weather from observed calm conditions', async (t) => {
  const input = { hub_city: 'Savannah', us_state_code: 'GA', forecast_days: 1 };
  const feeds = { accuweather_get_weather: { city: 'Savannah', condition: 'Clear' }, aaa_state_gas_prices: { states: [{ state_code: 'GA', diesel: 3.49, regular: 2.95 }] } };
  const { body } = await run(t, 'R50', input, { ...feeds,
    open_meteo_forecast: { daily: { temperature_2m_max: [18], wind_speed_10m_max: [null], precipitation_sum: [null] } },
  }, (url) => url.includes('weather.gov') ? { features: [{ properties: { severity: 'Moderate', headline: 'Flood Warning' } }] } : { articles: [] });
  assert.equal(body.weather_and_alerts.open_meteo_max_wind_kmh, null);
  assert.equal(body.weather_and_alerts.open_meteo_precip_sum_mm, null);
  assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  const calm = await run(t, 'R50', input, { ...feeds, open_meteo_forecast: { city: input.hub_city,
    daily: { time: [new Date().toISOString().slice(0, 10)], wind_speed_10m_max: [0], precipitation_sum: [0] },
    daily_units: { wind_speed_10m_max: 'km/h', precipitation_sum: 'mm' },
  } }, (url) => url.includes('weather.gov') ? { features: [] } : { articles: [] });
  assert.equal(calm.body.verdict, 'NORMAL_CORRIDOR_OPERATIONS');
  assert.equal(calm.body.weather_and_alerts.open_meteo_max_wind_kmh, 0);
});

it('R36 does not mistake one snapshot of attributed creatives for growth', async (t) => {
  const brand_name = 'Allbirds';
  const ads = [{ id: 'a', brand_name, landing_url: 'https://allbirds.com/shoes' },
    { id: 'b', brand_name, landing_url: 'https://allbirds.com/socks' }];
  const input = { domain: 'allbirds.com', brand_name };
  const feeds = { dataforseo_domain_tech: { technologies: { ecommerce: ['Shopify'] } },
    facebook_ads: { ads }, google_ads_company: { ads }, tiktok_ads: { ads },
    trustpilot_review_summary: { trustScore: 4.5, numberOfReviews: 640 } };
  const flat = await run(t, 'R36', input, { ...feeds, similarweb_overview: { monthlyVisits: 2850000 } });
  assert.notEqual(flat.body.verdict, 'SCALING_OMNICHANNEL_WINNER');
  const growth = await run(t, 'R36', input, { ...feeds,
    similarweb_overview: { monthlyVisits: 2850000, estimatedMonthlyVisits: { '2026-09-01': 2200000, '2026-10-01': 2850000 } } });
  assert.equal(growth.body.verdict, 'SCALING_OMNICHANNEL_WINNER');
});

it('R45 distinguishes a nearly exhausted fund from a well-capitalized lead', async (t) => {
  const investor_name = 'Northstar Ventures';
  const { body } = await run(t, 'R45', { investor_name }, {
    fundable_investor_search: { investors: [{ name: investor_name }] },
    yc_partners: { partners: [{ name: 'Example Partner' }] },
    fundmomentum_funds: { funds: [{ firm_name: investor_name, fund_name: 'Northstar I', raised_usd: 100000000, deployed_usd: 99999999 }] },
    surf_fund_portfolio: { investments: [{ project_name: 'Deal1', investor_name, is_lead: true }] },
  });
  assert.equal(body.dry_powder_and_activity.remaining_capital_usd, 1);
  assert.notEqual(body.verdict, 'HIGH_DRY_POWDER_ACTIVE_LEAD');
});

it('R48 preserves partial positive findings while identifying missing checks', async (t) => {
  const { body } = await run(t, 'R48', { domain: 'example.org', npm_packages: ['example@1.0.0', 'other@2.0.0'] }, {
    dataforseo_domain_tech: { technologies: { web_servers: ['Nginx'] } },
    strale_ssl_check: { valid: true, days_remaining: 90, issuer: 'DigiCert' },
    strale_dns_lookup: { records: { A: ['93.184.216.34'] } },
  }, (url) => url.includes('/example/') ? { advisoryKeys: [{ id: 'test-record' }] } : {});
  const checks = body.supply_chain_advisories;
  assert.deepEqual(checks.packages_checked, ['example@1.0.0']);
  assert.deepEqual(checks.packages_unavailable, ['other@2.0.0']);
  assert.equal(checks.osv_advisories_found, 1);
  assert.notEqual(body.verdict, 'LOW_EXTERNAL_EXPOSURE');
});

it('R50 ignores stale or wrong-city weather in risk decisions', async (t) => {
  for (const [city, date] of [['Savannah', '2010-01-01'], ['Seattle', new Date().toISOString().slice(0, 10)]]) {
    const { body } = await run(t, 'R50', { hub_city: 'Savannah', us_state_code: 'GA', forecast_days: 1 }, {
      accuweather_get_weather: { city: 'Savannah', condition: 'Clear' },
      open_meteo_forecast: { city, daily: { time: [date], wind_speed_10m_max: [100], precipitation_sum: [100] },
        daily_units: { wind_speed_10m_max: 'km/h', precipitation_sum: 'mm' } },
      aaa_state_gas_prices: { states: [{ state_code: 'GA', diesel: 3.49, regular: 2.95 }] },
    }, (url) => url.includes('weather.gov') ? { features: [] } : { articles: [] });
    assert.equal(body.verdict, 'LIMITED_EVIDENCE');
  }
});
