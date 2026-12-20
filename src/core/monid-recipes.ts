import { createHash, randomUUID } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BoundedTtlCache } from './cache.js';
import { dataFetch, type MonidRunResult } from './monid-data.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';

export type IngredientInputMode = 'queryParams' | 'body';
export type IngredientPricingModel = 'PER_CALL' | 'PER_UNIT_MATRIX' | 'PER_UNIT' | 'PER_RESULT';

export interface RecipeIngredientSpec {
  readonly id: RecipeIngredientId;
  readonly provider: string;
  readonly endpoint: string;
  readonly inputMode: IngredientInputMode;
  readonly pricingModel: IngredientPricingModel;
  readonly unitUsd: number;
  readonly maxCostUsd: number;
  readonly lockedRoute?: string;
  readonly maxLimit?: number;
  readonly defaultTtlMs: number;
  readonly timeoutMs: number;
  readonly summary: string;
}

const HOUR = 60 * 60 * 1000;

/**
 * Verified Monid ingredients (live `monid inspect` checked 2026-12-20, $0.00 read-only).
 * Server-locked routes and hard per-call cost ceilings prevent silent price drift or
 * PER_RESULT multiplier overruns.
 */
export const RECIPE_INGREDIENTS = {
  amazon_product: {
    id: 'amazon_product',
    provider: 'litescrape',
    endpoint: '/amazon/product',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 22_000,
    summary: 'Amazon product details, price, rating, category, dimensions & weight by ASIN',
  },
  amazon_search: {
    id: 'amazon_search',
    provider: 'litescrape',
    endpoint: '/amazon/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 28_000,
    summary: 'Amazon search result page for keyword competition & price bands',
  },
  amazon_offers: {
    id: 'amazon_offers',
    provider: 'anyapi',
    endpoint: '/amazon.offers',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.00085,
    maxCostUsd: 0.001,
    lockedRoute: 'badger',
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 14_000,
    summary: 'Amazon live seller offers, BuyBox winner & FBA/FBM seller count (locked route: badger)',
  },
  amazon_reviews: {
    id: 'amazon_reviews',
    provider: 'crawl4ai',
    endpoint: '/amazon/reviews',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00138,
    maxCostUsd: 0.0016,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Recent Amazon customer reviews for defect & return-risk clustering (bounded limit)',
  },
  alibaba1688_detail: {
    id: 'alibaba1688_detail',
    provider: 'everyinfra',
    endpoint: '/alibaba1688/product_detail',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.002444,
    maxCostUsd: 0.0028,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 32_000,
    summary: '1688 supplier product tier pricing, MOQ & specs by product URL',
  },
  google_shopping: {
    id: 'google_shopping',
    provider: 'litescrape',
    endpoint: '/google/shopping',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 32_000,
    summary: 'Google Shopping retail offer price bands',
  },
  walmart_search: {
    id: 'walmart_search',
    provider: 'litescrape',
    endpoint: '/walmart/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 32_000,
    summary: 'Walmart US search listings for retail channel price comparison',
  },
  linkedin_company: {
    id: 'linkedin_company',
    provider: 'litescrape',
    endpoint: '/linkedin/company',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 28_000,
    summary: 'LinkedIn company profile, employee headcount, HQ & website consistency',
  },
  linkedin_jobs: {
    id: 'linkedin_jobs',
    provider: 'litescrape',
    endpoint: '/linkedin/jobs',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Active LinkedIn job postings as live operational hiring signal',
  },
  similarweb_overview: {
    id: 'similarweb_overview',
    provider: 'anyapi',
    endpoint: '/similarweb.overview',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.00081,
    maxCostUsd: 0.001,
    lockedRoute: 'albatross',
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 15_000,
    summary: 'Similarweb monthly visits, global rank & traffic footprint (locked route: albatross)',
  },
  tendata_company_list: {
    id: 'tendata_company_list',
    provider: 'tendata',
    endpoint: '/v2/company/list',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0,
    maxCostUsd: 0,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 14_000,
    summary: 'Tendata zero-cost importer/exporter directory match',
  },
  tendata_row_count: {
    id: 'tendata_row_count',
    provider: 'tendata',
    endpoint: '/v2/trade/row-count',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0,
    maxCostUsd: 0,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 14_000,
    summary: 'Tendata zero-cost customs bill-of-lading activity count probe',
  },
  facebook_ads: {
    id: 'facebook_ads',
    provider: 'anyapi',
    endpoint: '/facebook.ads_search',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.00075,
    maxCostUsd: 0.001,
    lockedRoute: 'albatross',
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 15_000,
    summary: 'Meta Ad Library active creatives, start dates & landing URLs (locked route: albatross)',
  },
  google_ads_company: {
    id: 'google_ads_company',
    provider: 'anyapi',
    endpoint: '/google_ads.company_ads',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.00039,
    maxCostUsd: 0.0006,
    lockedRoute: 'armadillo',
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 15_000,
    summary: 'Google Ads Transparency Center active creatives by advertiser domain (locked route: armadillo)',
  },
  tiktok_ads: {
    id: 'tiktok_ads',
    provider: 'anyapi',
    endpoint: '/tiktok.ad_library_search',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.0008,
    maxCostUsd: 0.001,
    lockedRoute: 'lemur',
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 35_000,
    summary: 'TikTok Commercial Content Library active ads by brand/query (locked route: lemur)',
  },
  google_ads_serp: {
    id: 'google_ads_serp',
    provider: 'litescrape',
    endpoint: '/google/ads',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Google SERP sponsored ads snapshot by query & location',
  },
  google_search: {
    id: 'google_search',
    provider: 'litescrape',
    endpoint: '/google/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 25_000,
    summary: 'Google organic SERP top results & rank positions',
  },
  google_ai_overview: {
    id: 'google_ai_overview',
    provider: 'litescrape',
    endpoint: '/google/ai-overview',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 40_000,
    summary: 'Google AI Overview synthesized answer text & cited sources',
  },
  chatgpt_ask: {
    id: 'chatgpt_ask',
    provider: 'cloro',
    endpoint: '/chatgpt/ask',
    inputMode: 'body',
    pricingModel: 'PER_UNIT',
    unitUsd: 0.004,
    maxCostUsd: 0.0045,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 45_000,
    summary: 'Live ChatGPT search answer text, brand mentions & cited URLs via Cloro',
  },
  ebay_accepted_offers: {
    id: 'ebay_accepted_offers',
    provider: 'anyapi',
    endpoint: '/ebay.accepted_offers',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.003,
    maxCostUsd: 0.0035,
    lockedRoute: 'compsapi',
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 16_000,
    summary: 'Verified eBay real sold & best-offer accepted comps (locked route: compsapi, 100% uptime)',
  },
  ebay_search: {
    id: 'ebay_search',
    provider: 'litescrape',
    endpoint: '/ebay/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 20_000,
    summary: 'Live eBay active listings & asking-price distribution',
  },
  reddit_search: {
    id: 'reddit_search',
    provider: 'anyapi',
    endpoint: '/reddit.search',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.0003,
    maxCostUsd: 0.0004,
    lockedRoute: 'backchannel',
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 22_000,
    summary: 'Reddit live thread search (locked route: backchannel)',
  },
  g2_profile: {
    id: 'g2_profile',
    provider: 'everyinfra',
    endpoint: '/g2/profile',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.001389,
    maxCostUsd: 0.0016,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 45_000,
    summary: 'G2 SaaS product rating, review count & category positioning',
  },
  app_store_product: {
    id: 'app_store_product',
    provider: 'litescrape',
    endpoint: '/app-store/product',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 14_000,
    summary: 'Apple App Store product details & version metadata',
  },
  google_play_product: {
    id: 'google_play_product',
    provider: 'litescrape',
    endpoint: '/google-play/product',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 14_000,
    summary: 'Google Play product details & install metadata',
  },
  google_play_reviews: {
    id: 'google_play_reviews',
    provider: 'litescrape',
    endpoint: '/google-play/reviews',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Google Play recent customer reviews',
  },
  yelp_reviews: {
    id: 'yelp_reviews',
    provider: 'litescrape',
    endpoint: '/yelp/reviews',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 14_000,
    summary: 'Yelp local business customer reviews',
  },
  app_store_reviews: {
    id: 'app_store_reviews',
    provider: 'litescrape',
    endpoint: '/app-store/reviews',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Recent App Store reviews for one storefront and app ID',
  },
  sec_insider_trading: {
    id: 'sec_insider_trading',
    provider: 'secform4',
    endpoint: '/get_company_insider_trading',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.01,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Company insider purchases and sales by SEC CIK',
  },
  google_maps_reviews: {
    id: 'google_maps_reviews',
    provider: 'crawl4ai',
    endpoint: '/google/maps-reviews',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00014,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Google Maps review sample for one place',
  },
  google_patents: {
    id: 'google_patents',
    provider: 'litescrape',
    endpoint: '/google/patents',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Google Patents publication search',
  },
  google_patents_serper: {
    id: 'google_patents_serper',
    provider: 'anyapi',
    endpoint: '/google.patents',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.00099,
    maxCostUsd: 0.001,
    lockedRoute: 'serper',
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Patent metadata cross-check using the locked Serper route',
  },
  // --- ADR-0016 Wave 1 High-Scarcity Monid Ingredients (live monid_inspect verified 2026-12-20) ---
  zillow_property: {
    id: 'zillow_property',
    provider: 'zillow',
    endpoint: '/get_property_details',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Zillow property details: list price, beds/baths, sqft, tax assessment & listing metadata by zpid',
  },
  zillow_zestimate: {
    id: 'zillow_zestimate',
    provider: 'zillow',
    endpoint: '/get_zestimate',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.03,
    maxCostUsd: 0.035,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 15_000,
    summary: 'Zillow automated home valuation (Zestimate) and long-term Rent Zestimate by zpid',
  },
  zillow_neighborhood: {
    id: 'zillow_neighborhood',
    provider: 'zillow',
    endpoint: '/get_neighborhood_data',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.024,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 26_000,
    summary: 'Zillow area ZHVI home-value index, 100-month rent index (ZORI) and sale-to-list market stats',
  },
  zillow_mortgage_rates: {
    id: 'zillow_mortgage_rates',
    provider: 'zillow',
    endpoint: '/get_mortgage_rates',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.05,
    maxCostUsd: 0.055,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Daily Zillow Home Loans 30-year fixed, 15-year fixed, FHA and VA mortgage interest rates',
  },
  airbnb_search: {
    id: 'airbnb_search',
    provider: 'litescrape',
    endpoint: '/airbnb/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0002,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Live Airbnb short-term rental comps by destination, dates, room type and bedrooms',
  },
  booking_search: {
    id: 'booking_search',
    provider: 'anyapi',
    endpoint: '/booking.search',
    inputMode: 'body',
    pricingModel: 'PER_UNIT_MATRIX',
    unitUsd: 0.0008,
    maxCostUsd: 0.001,
    lockedRoute: 'badger',
    maxLimit: 10,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Live Booking.com nightly hotel rate anchor on locked low-cost badger route',
  },
  stockanalysis_stats: {
    id: 'stockanalysis_stats',
    provider: 'stockanalysis',
    endpoint: '/get_stock_statistics',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'StockAnalysis valuation multiples, margins, cash flow, short interest and analyst forecasts',
  },
  nasdaq_financials: {
    id: 'nasdaq_financials',
    provider: 'nasdaq',
    endpoint: '/get_stock_financials',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Nasdaq 4-period annual or quarterly income statement, balance sheet and cash flow ratios',
  },
  marketbeat_analyst_ratings: {
    id: 'marketbeat_analyst_ratings',
    provider: 'marketbeat',
    endpoint: '/get_analyst_ratings',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.024,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 20_000,
    summary: 'MarketBeat Wall Street analyst buy/hold/sell consensus counts and 3-year trend',
  },
  finviz_news_sentiment: {
    id: 'finviz_news_sentiment',
    provider: 'finviz',
    endpoint: '/get_stock_news_sentiment',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 2 * HOUR,
    timeoutMs: 16_000,
    summary: 'Finviz ticker news headlines tagged with positive, negative or neutral sentiment',
  },
  surf_pm_pairs: {
    id: 'surf_pm_pairs',
    provider: 'surf',
    endpoint: '/prediction-market/matching/pairs',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.024,
    maxCostUsd: 0.026,
    maxLimit: 20,
    defaultTtlMs: 15 * 60_000,
    timeoutMs: 16_000,
    summary: 'Surf cross-venue Polymarket vs Kalshi matched event pairs with live price spread',
  },
  surf_polymarket_markets: {
    id: 'surf_polymarket_markets',
    provider: 'surf',
    endpoint: '/prediction-market/polymarket/markets',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.024,
    maxCostUsd: 0.026,
    maxLimit: 10,
    defaultTtlMs: 15 * 60_000,
    timeoutMs: 14_000,
    summary: 'Surf Polymarket outcome details and condition_id lookup by market_slug',
  },
  surf_polymarket_smart_money: {
    id: 'surf_polymarket_smart_money',
    provider: 'surf',
    endpoint: '/prediction-market/polymarket/smart-money',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.024,
    maxCostUsd: 0.026,
    maxLimit: 20,
    defaultTtlMs: 15 * 60_000,
    timeoutMs: 18_000,
    summary: 'Surf Polymarket smart-wallet positioning and conviction direction per market',
  },
  blockrun_uma_markets: {
    id: 'blockrun_uma_markets',
    provider: 'blockrun.ai',
    endpoint: '/api/v1/pm/polymarket/uma/markets',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.0085,
    maxCostUsd: 0.01,
    defaultTtlMs: 30 * 60_000,
    timeoutMs: 16_000,
    summary: 'BlockRun Polymarket UMA optimistic-oracle proposed and disputed resolution queue',
  },
  xiaohongshu_search: {
    id: 'xiaohongshu_search',
    provider: 'everyinfra',
    endpoint: '/xiaohongshu/search',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.005556,
    maxCostUsd: 0.0065,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 30_000,
    summary: 'Xiaohongshu trending notes search with likes, collects, comments and commercial tags',
  },
  douyin_product_search: {
    id: 'douyin_product_search',
    provider: 'everyinfra',
    endpoint: '/douyin/product_search',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.008,
    maxCostUsd: 0.009,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 70_000,
    summary: 'Douyin Mall product search with CNY price, 30-day sales, review ratio and creator count',
  },
  alibaba1688_search: {
    id: 'alibaba1688_search',
    provider: 'everyinfra',
    endpoint: '/alibaba1688/search',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.002778,
    maxCostUsd: 0.0035,
    maxLimit: 20,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 90_000,
    summary: '1688 wholesale offers search capped to 1 block (20 rows) for factory price bands and MOQs',
  },
  scrapecreators_social_profiles: {
    id: 'scrapecreators_social_profiles',
    provider: 'scrapecreators',
    endpoint: '/creators/social-profiles',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.0188,
    maxCostUsd: 0.02,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 28_000,
    summary: 'Cross-platform creator identity resolution across TikTok, Instagram, YouTube, X and Facebook',
  },
  scrapecreators_tiktok_videos: {
    id: 'scrapecreators_tiktok_videos',
    provider: 'scrapecreators',
    endpoint: '/tiktok/profile-videos',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00188,
    maxCostUsd: 0.0022,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 22_000,
    summary: 'TikTok creator video feed with play, like, comment, share and save dispersion metrics',
  },
  tiktok_shop_creator: {
    id: 'tiktok_shop_creator',
    provider: 'everyinfra',
    endpoint: '/tiktok/shop_creator',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.000556,
    maxCostUsd: 0.0008,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 26_000,
    summary: 'TikTok Shop creator commerce profile: promoted products, units sold, average views & categories',
  },
  tiktok_profile: {
    id: 'tiktok_profile',
    provider: 'crawl4ai',
    endpoint: '/tiktok/profile',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00025,
    maxCostUsd: 0.0004,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'TikTok profile followers, total likes, video count, verified status and bio',
  },
  x_search_posts: {
    id: 'x_search_posts',
    provider: 'scrapecreators',
    endpoint: '/twitter/search-posts',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00188,
    maxCostUsd: 0.0022,
    defaultTtlMs: 2 * HOUR,
    timeoutMs: 24_000,
    summary: 'Public X (Twitter) post search with text, views, likes and retweets for live sentiment',
  },
  fundable_company: {
    id: 'fundable_company',
    provider: 'fundable',
    endpoint: '/company',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.06,
    maxCostUsd: 0.065,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 14_000,
    summary: 'Fundable company profile: funding rounds, total raised, latest valuation, investors and headcount',
  },
  dataforseo_domain_tech: {
    id: 'dataforseo_domain_tech',
    provider: 'dataforseo',
    endpoint: '/domain/domain-technologies',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.012,
    maxCostUsd: 0.015,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 14_000,
    summary: 'DataForSEO detected domain technology stack tree (CMS, analytics, CRM, CDN, ecommerce, ads)',
  },
  ahrefs_domain_rating: {
    id: 'ahrefs_domain_rating',
    provider: 'ahrefs',
    endpoint: '/site-explorer/domain-rating',
    inputMode: 'queryParams',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.00129,
    maxCostUsd: 0.002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 12_000,
    summary: 'Ahrefs Domain Rating (0-100) and global link-authority rank for a target domain',
  },
  ahrefs_backlinks_stats: {
    id: 'ahrefs_backlinks_stats',
    provider: 'ahrefs',
    endpoint: '/site-explorer/backlinks-stats',
    inputMode: 'queryParams',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.00774,
    maxCostUsd: 0.01,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 28_000,
    summary: 'Ahrefs live vs all-time backlinks and referring-domain totals for link-decay detection',
  },
  ahrefs_anchors: {
    id: 'ahrefs_anchors',
    provider: 'ahrefs',
    endpoint: '/site-explorer/anchors',
    inputMode: 'queryParams',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.005805,
    maxCostUsd: 0.032,
    maxLimit: 5,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Ahrefs top-5 backlink anchor texts (hard-capped at limit<=5) for spam/PBN risk checks',
  },
  // ---------------------------------------------------------------------------
  // Wave 2 (R20-R30) live-verified high-scarcity Monid ingredients (2026-12-20)
  // ---------------------------------------------------------------------------
  carfax_value: {
    id: 'carfax_value',
    provider: 'carfax',
    endpoint: '/get_carfax_value',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 20_000,
    summary: 'CARFAX Value onePrice estimate, listing price, value badge (GREAT/GOOD/FAIR/HIGH) and payment quote by VIN',
  },
  carfax_history: {
    id: 'carfax_history',
    provider: 'carfax',
    endpoint: '/get_vehicle_history_summary',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 15_000,
    summary: 'CARFAX vehicle history summary: accidents, ownership count, service records and personal/fleet use by VIN',
  },
  carfax_listing: {
    id: 'carfax_listing',
    provider: 'carfax',
    endpoint: '/get_listing_detail',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 22_000,
    summary: 'CARFAX active vehicle listing specs, mileage, dealer details, reliability rating and price badge by VIN',
  },
  edmunds_vehicle: {
    id: 'edmunds_vehicle',
    provider: 'edmunds',
    endpoint: '/get_vehicle_details',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 20_000,
    summary: 'Edmunds vehicle listing details, market pricing, specs, history and dealer info by 17-char VIN',
  },
  edmunds_inventory: {
    id: 'edmunds_inventory',
    provider: 'edmunds',
    endpoint: '/search_inventory',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 28_000,
    summary: 'Edmunds comparable used/new vehicle inventory near a US ZIP with price, mileage and deal ratings',
  },
  crexi_property_detail: {
    id: 'crexi_property_detail',
    provider: 'everyinfra',
    endpoint: '/crexi/property_detail',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.001389,
    maxCostUsd: 0.002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 24_000,
    summary: 'Crexi commercial real estate listing detail: asking price, subtypes, tenancy, occupancy and location',
  },
  crexi_search: {
    id: 'crexi_search',
    provider: 'everyinfra',
    endpoint: '/crexi/search',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.001389,
    maxCostUsd: 0.002,
    maxLimit: 20,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 30_000,
    summary: 'Crexi commercial retail/office sale & lease comparables capped to 1 block (20 rows) by state/type',
  },
  census_query: {
    id: 'census_query',
    provider: 'censusdata.xyz',
    endpoint: '/query',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 32_000,
    summary: 'US Census Bureau ACS demographic query (income, population, rent, home value, commute, education) by geography',
  },
  iqair_city: {
    id: 'iqair_city',
    provider: 'iqair',
    endpoint: '/get_city_air_quality',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 20_000,
    summary: 'IQAir city AQI, PM2.5/pollutant concentrations, weather and health livability ratings',
  },
  levels_company: {
    id: 'levels_company',
    provider: 'levels.fyi',
    endpoint: '/get_company_overview',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 20_000,
    summary: 'Levels.fyi tech employer overview, vesting schedule, HQ, ticker and supported job families',
  },
  levels_salary_data: {
    id: 'levels_salary_data',
    provider: 'levels.fyi',
    endpoint: '/get_salary_data',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 22_000,
    summary: 'Levels.fyi company & job-family level bands with base/bonus/stock total-comp percentiles',
  },
  levels_h1b_salaries: {
    id: 'levels_h1b_salaries',
    provider: 'levels.fyi',
    endpoint: '/get_h1b_salaries',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 18_000,
    summary: 'Levels.fyi verified H-1B visa LCA salary filings by year with wage, title, location and status',
  },
  glassdoor_profile: {
    id: 'glassdoor_profile',
    provider: 'everyinfra',
    endpoint: '/glassdoor/profile',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.001389,
    maxCostUsd: 0.002,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 28_000,
    summary: 'Glassdoor employer overview, headcount/revenue band, awards and competitor benchmarks',
  },
  indeed_company_reviews: {
    id: 'indeed_company_reviews',
    provider: 'everyinfra',
    endpoint: '/indeed/company_reviews',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.001389,
    maxCostUsd: 0.002,
    maxLimit: 20,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 36_000,
    summary: 'Indeed employee reviews capped to 20 rows: pay, culture, job security, management & work-life sub-ratings',
  },
  aa_llm_leaderboard: {
    id: 'aa_llm_leaderboard',
    provider: 'artificial-analysis',
    endpoint: '/get_llm_providers_leaderboard',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 24_000,
    summary: 'Artificial Analysis live LLM API provider leaderboard: intelligence, token pricing, tokens/sec and TTFT',
  },
  aa_cost_per_task: {
    id: 'aa_cost_per_task',
    provider: 'artificial-analysis',
    endpoint: '/get_cost_per_task',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.05,
    maxCostUsd: 0.055,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 30_000,
    summary: 'Artificial Analysis per-model Intelligence Index vs Cost-Per-Task, reasoning token overhead and E2E latency',
  },
  lmarena_coding_models: {
    id: 'lmarena_coding_models',
    provider: 'lmarena',
    endpoint: '/get_best_coding_models',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 75_000,
    summary: 'LMArena Code Arena & Text Arena Elo leaderboard snapshot for blind human-preference quality calibration',
  },
  sec_13d_filings: {
    id: 'sec_13d_filings',
    provider: 'secform4',
    endpoint: '/get_13d_filings',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 2 * HOUR,
    timeoutMs: 15_000,
    summary: 'Recent SEC Schedule 13D activist investor filings (>5% stakes) with filer, issuer and stake details',
  },
  sec_hedge_fund_portfolio: {
    id: 'sec_hedge_fund_portfolio',
    provider: 'secform4',
    endpoint: '/get_hedge_fund_portfolio',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 20_000,
    summary: 'Institutional / hedge-fund 13F portfolio holdings, quarterly money flow and S&P 500 comparison by CIK',
  },
  congress_trades: {
    id: 'congress_trades',
    provider: 'api.kadec0.xyz',
    endpoint: '/v1/congress-trades',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.05,
    maxCostUsd: 0.055,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 24_000,
    summary: 'US Congressional STOCK Act trades (House & Senate) filtered by ticker, chamber, politician or date range',
  },
  defillama_emissions: {
    id: 'defillama_emissions',
    provider: 'defillama',
    endpoint: '/api/emissions',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.0006,
    maxCostUsd: 0.001,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'DefiLlama protocol token emissions & unlock metadata catalog across DeFi protocols',
  },
  surf_project_detail: {
    id: 'surf_project_detail',
    provider: 'surf',
    endpoint: '/project/detail',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.012,
    maxCostUsd: 0.015,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Surf crypto/DeFi project profile: token price, market cap, FDV, circulating supply, chains and funding',
  },
  surf_defi_metrics: {
    id: 'surf_defi_metrics',
    provider: 'surf',
    endpoint: '/project/defi/metrics',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.012,
    maxCostUsd: 0.015,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 16_000,
    summary: 'Surf historical DeFi protocol time-series (TVL, fees, revenue, volume, active users) by protocol and chain',
  },
  surf_tokenomics: {
    id: 'surf_tokenomics',
    provider: 'surf',
    endpoint: '/token/tokenomics',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.012,
    maxCostUsd: 0.015,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Surf token unlock schedule time-series with allocation breakdowns and unlocked-supply percentage',
  },
  twitter_mindshare: {
    id: 'twitter_mindshare',
    provider: 'twitterdata.io',
    endpoint: '/analytics/users/mindshare',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00025,
    maxCostUsd: 0.0005,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 18_000,
    summary: 'TwitterData crypto project social mindshare time-series and category rank share ratio',
  },
  clutch_company_profile: {
    id: 'clutch_company_profile',
    provider: 'clutch',
    endpoint: '/get_company_profile',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.025,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Clutch B2B agency profile: verified rating, min project size, hourly rate, headcount and service mix',
  },
  clutch_company_reviews: {
    id: 'clutch_company_reviews',
    provider: 'clutch',
    endpoint: '/get_company_reviews',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 18_000,
    summary: 'Clutch verified client project reviews with ratings, project budgets, timelines and service lines',
  },
  trustpilot_review_summary: {
    id: 'trustpilot_review_summary',
    provider: 'trustpilot',
    endpoint: '/get_company_review_summary',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.05,
    maxCostUsd: 0.055,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 24_000,
    summary: 'Trustpilot company rating breakdown, review topics, AI complaint summary and recent review texts',
  },
  gemini_ask: {
    id: 'gemini_ask',
    provider: 'cloro',
    endpoint: '/gemini/ask',
    inputMode: 'body',
    pricingModel: 'PER_UNIT',
    unitUsd: 0.0024,
    maxCostUsd: 0.005,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 45_000,
    summary: 'Live Gemini consumer-app answer, citation pills, cited sources and searched pages for GEO brand audits',
  },
  google_ai_mode: {
    id: 'google_ai_mode',
    provider: 'cloro',
    endpoint: '/google/ai-mode',
    inputMode: 'body',
    pricingModel: 'PER_UNIT',
    unitUsd: 0.0024,
    maxCostUsd: 0.005,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 35_000,
    summary: 'Live Google AI Mode answer, cited sources, citation pills and inline product recommendations',
  },
  bing_ai_mode: {
    id: 'bing_ai_mode',
    provider: 'cloro',
    endpoint: '/bing/ai-mode',
    inputMode: 'body',
    pricingModel: 'PER_UNIT',
    unitUsd: 0.0024,
    maxCostUsd: 0.005,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 32_000,
    summary: 'Live Bing AI Mode answer and source citations for cross-engine AI share-of-voice tracking',
  },
  velabreakout_company: {
    id: 'velabreakout_company',
    provider: 'velabreakout',
    endpoint: '/company',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 30_000,
    summary: 'Vela Breakout measured startup growth signals: web rank, package/AI usage, open roles and peer percentiles',
  },
  yc_company: {
    id: 'yc_company',
    provider: 'ycombinator',
    endpoint: '/get_company',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 24 * HOUR,
    timeoutMs: 16_000,
    summary: 'Y Combinator company profile: batch, founders with bios, team size, status, tags and social links',
  },
  wellfound_company: {
    id: 'wellfound_company',
    provider: 'wellfound',
    endpoint: '/get_company_profile',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.025,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Wellfound (AngelList) startup profile: team size band, badges, stage and hiring metadata',
  },
  stockanalysis_ipo_calendar: {
    id: 'stockanalysis_ipo_calendar',
    provider: 'stockanalysis',
    endpoint: '/get_ipo_calendar',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 20_000,
    summary: 'StockAnalysis upcoming IPO calendar: ticker, IPO date, exchange, price range, shares and valuation',
  },
  homes_for_rent: {
    id: 'homes_for_rent',
    provider: 'homes.com',
    endpoint: '/search_properties_for_rent',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.025,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 30_000,
    summary: 'Homes.com live US rental listings (up to 40/page) with rent, beds, baths and square footage by city',
  },
  aaa_gas_metro: {
    id: 'aaa_gas_metro',
    provider: 'aaa-gas-prices',
    endpoint: '/get_lowest_metro_prices',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 20_000,
    summary: 'AAA state metro regular/mid/premium/diesel gas prices sorted by lowest metro cost',
  },
  // ---------------------------------------------------------------------------
  // Wave 3 (R31-R40) live-verified high-scarcity Monid ingredients (2026-12-20)
  // ---------------------------------------------------------------------------
  douyin_live_product_search: {
    id: 'douyin_live_product_search',
    provider: 'everyinfra',
    endpoint: '/douyin/live_product_search',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.000556,
    maxCostUsd: 0.0025,
    maxLimit: 3,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 32_000,
    summary: 'Douyin live-stream product search capped to 3 rows with SKU, CNY price, shop ID and live room ID',
  },
  douyin_product_detail: {
    id: 'douyin_product_detail',
    provider: 'everyinfra',
    endpoint: '/douyin/product_detail',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.008,
    maxCostUsd: 0.01,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 56_000,
    summary: 'Douyin Mall product detail by numeric product_id: discount price, sold count, shop name and variants',
  },
  google_trends_interest: {
    id: 'google_trends_interest',
    provider: 'everyinfra',
    endpoint: '/google_trends/interest_over_time',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.008806,
    maxCostUsd: 0.011,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Google Trends 0-100 interest-over-time series for 1-5 keywords with country and time_window targeting',
  },
  youtube_search: {
    id: 'youtube_search',
    provider: 'litescrape',
    endpoint: '/youtube/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0003,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 12_000,
    summary: 'YouTube video search returning ranked video_id, title, channel, link and publish metadata',
  },
  youtube_transcript: {
    id: 'youtube_transcript',
    provider: 'scrapecreators',
    endpoint: '/youtube/video-transcript',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00188,
    maxCostUsd: 0.0025,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 24_000,
    summary: 'YouTube timed captions and plain-text transcript by video URL for sponsor-read extraction',
  },
  youtube_comments: {
    id: 'youtube_comments',
    provider: 'scrapecreators',
    endpoint: '/youtube/video-comments',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00188,
    maxCostUsd: 0.0025,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 26_000,
    summary: 'YouTube top or newest viewer comments with likes and reply counts by video URL',
  },
  dataforseo_youtube_comments: {
    id: 'dataforseo_youtube_comments',
    provider: 'dataforseo',
    endpoint: '/serp/youtube-comments',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.002,
    maxCostUsd: 0.004,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 15_000,
    summary: 'DataForSEO YouTube SERP comments by video_id (depth 20) with pinned/hearted and author signals',
  },
  channel3_brands_search: {
    id: 'channel3_brands_search',
    provider: 'channel3',
    endpoint: '/v1/brands/search',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0,
    maxCostUsd: 0.0005,
    maxLimit: 10,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 12_000,
    summary: 'Channel3 canonical brand catalog lookup returning verified brand IDs, names and descriptions',
  },
  tiktok_hashtag_posts: {
    id: 'tiktok_hashtag_posts',
    provider: 'litescrape',
    endpoint: '/tiktok/search-hashtag',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.00015,
    maxCostUsd: 0.0003,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 28_000,
    summary: 'TikTok public hashtag post feed with views, likes, shares, author stats and sound metadata',
  },
  tiktok_trending_hashtags: {
    id: 'tiktok_trending_hashtags',
    provider: 'everyinfra',
    endpoint: '/tiktok/trending_hashtags',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.000806,
    maxCostUsd: 0.0012,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 14_000,
    summary: 'TikTok market trending hashtags over 7d/30d/90d with rank, video count, views and daily trend curve',
  },
  tikhub_creator_milestones: {
    id: 'tikhub_creator_milestones',
    provider: 'tikhub',
    endpoint: '/api/v1/tiktok/analytics/fetch_creator_info_and_milestones',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.001,
    maxCostUsd: 0.0015,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 12_000,
    summary: 'TikHub TikTok creator follower/like totals and dated growth milestones by user_id',
  },
  xiaohongshu_product_search: {
    id: 'xiaohongshu_product_search',
    provider: 'everyinfra',
    endpoint: '/xiaohongshu/product_search',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.005556,
    maxCostUsd: 0.007,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 14_000,
    summary: 'Xiaohongshu store SKU search returning 24-char product IDs, CNY price, sold count and shop names',
  },
  xiaohongshu_product_detail: {
    id: 'xiaohongshu_product_detail',
    provider: 'everyinfra',
    endpoint: '/xiaohongshu/product_detail',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.005556,
    maxCostUsd: 0.007,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 16_000,
    summary: 'Xiaohongshu store SKU detail: price vs original price, sold count, stock and shop rating/followers',
  },
  xiaohongshu_reviews: {
    id: 'xiaohongshu_reviews',
    provider: 'everyinfra',
    endpoint: '/xiaohongshu/reviews',
    inputMode: 'body',
    pricingModel: 'PER_CALL',
    unitUsd: 0.005556,
    maxCostUsd: 0.007,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 22_000,
    summary: 'Xiaohongshu store buyer reviews (up to 20/page) with 5-star, service/logistics ratings and tags',
  },
  taobao_search: {
    id: 'taobao_search',
    provider: 'everyinfra',
    endpoint: '/taobao/search',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.0135,
    maxCostUsd: 0.016,
    maxLimit: 20,
    defaultTtlMs: 6 * HOUR,
    timeoutMs: 18_000,
    summary: 'Taobao/Tmall listings search capped to 20 rows with CNY price, Tmall badge, location and sales',
  },
  g2_search_software: {
    id: 'g2_search_software',
    provider: 'g2',
    endpoint: '/search_software',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.02,
    maxCostUsd: 0.024,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 20_000,
    summary: 'G2 full-text software catalog search returning product slugs, average ratings and review counts',
  },
  g2_alternatives: {
    id: 'g2_alternatives',
    provider: 'everyinfra',
    endpoint: '/g2/alternatives',
    inputMode: 'body',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.001389,
    maxCostUsd: 0.002,
    maxLimit: 10,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 24_000,
    summary: 'G2 top-10 software alternatives by slug/URL with vendor, rating, entry price and category rank',
  },
  capterra_search_software: {
    id: 'capterra_search_software',
    provider: 'capterra',
    endpoint: '/search_software',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 16_000,
    summary: 'Capterra software catalog search returning numeric product_id, URL slug and product name',
  },
  capterra_product_reviews: {
    id: 'capterra_product_reviews',
    provider: 'capterra',
    endpoint: '/get_product_reviews',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.01,
    maxCostUsd: 0.012,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 28_000,
    summary: 'Capterra paginated software buyer reviews (up to 25/page) with rating, pros and cons text',
  },
  serpapi_google_hotels: {
    id: 'serpapi_google_hotels',
    provider: 'serpapi',
    endpoint: '/google/hotels',
    inputMode: 'queryParams',
    pricingModel: 'PER_CALL',
    unitUsd: 0.015,
    maxCostUsd: 0.018,
    defaultTtlMs: 4 * HOUR,
    timeoutMs: 16_000,
    summary: 'Google Hotels live nightly rates, total rates, OTA price breakdowns, ratings and hotel class',
  },
  ahrefs_keywords_overview: {
    id: 'ahrefs_keywords_overview',
    provider: 'ahrefs',
    endpoint: '/keywords-explorer/overview',
    inputMode: 'queryParams',
    pricingModel: 'PER_RESULT',
    unitUsd: 0.02709,
    maxCostUsd: 0.085,
    defaultTtlMs: 12 * HOUR,
    timeoutMs: 12_000,
    summary: 'Ahrefs Keywords Explorer metrics (volume, KD, traffic potential, intent, CPC) for <=3 target keywords',
  },
} as const satisfies Record<string, Omit<RecipeIngredientSpec, 'id'> & { readonly id: string }>;

export type RecipeIngredientId = keyof typeof RECIPE_INGREDIENTS;

export const ALL_RECIPE_INGREDIENT_IDS = Object.keys(RECIPE_INGREDIENTS) as RecipeIngredientId[];

export type IngredientParams = Record<
  string,
  string | number | boolean | string[] | Record<string, string | number | boolean> | undefined
>;

export interface RecipeIngredientCallResult {
  readonly ingredientId: RecipeIngredientId;
  readonly provider: string;
  readonly endpoint: string;
  readonly route?: string;
  readonly value: unknown;
  readonly usd: number;
  readonly cached: boolean;
  readonly fetchedAt: string;
}

export interface RecipeCachedPayload {
  readonly value: unknown;
  readonly fetchedAt: string;
}

export type RecipeIngredientRunner = ((
  ingredientId: RecipeIngredientId,
  params: IngredientParams,
) => Promise<RecipeIngredientCallResult>) & {
  readonly enabledIngredients?: ReadonlySet<RecipeIngredientId>;
};

export interface RecipeMonidGateway {
  createBudgetGuard(usd: number): unknown;
  createCircuitBreaker(): unknown;
  runMonidRest(
    spec: {
      provider: string;
      endpoint: string;
      input: {
        queryParams?: Record<string, string | number | boolean | string[]>;
        body?: Record<string, unknown>;
      };
      tag: string;
      bucketKey: string;
      maxCost: number;
      estimatedCostUsd: number;
    },
    options: Record<string, unknown>,
  ): Promise<MonidRunResult>;
}

export interface RecipeSourcePolicy {
  readonly configured: boolean;
  readonly dailyUsd: number | null;
  readonly cacheTtlMs: number;
  readonly enabled: Readonly<Record<RecipeIngredientId, boolean>>;
  readonly enabledList: readonly RecipeIngredientId[];
}

export function recipeSourcePolicy(env: NodeJS.ProcessEnv = process.env): RecipeSourcePolicy {
  const gateway = env.RECIPE_MONID_GATEWAY_PATH?.trim() || '';
  const key = env.RECIPE_MONID_API_KEY?.trim() || '';
  // Only the explicit operator setting removes the daily ceiling. Typos fail closed.
  const rawDaily = env.RECIPE_MONID_DAILY_USD?.trim().toLowerCase();
  const daily = Number(rawDaily);
  const rawTtl = Number(env.RECIPE_CACHE_TTL_MS ?? String(6 * HOUR));
  const cacheTtlMs = Number.isFinite(rawTtl) && rawTtl >= 60_000 ? Math.min(rawTtl, 7 * 24 * HOUR) : 6 * HOUR;
  const allowTokens = new Set(
    (env.RECIPE_MONID_SOURCES ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  const allowAll = allowTokens.has('all') || allowTokens.has('*');
  const configured = Boolean(gateway && isAbsolute(gateway) && key);
  const dailyUsd = rawDaily === 'unlimited' ? null : Number.isFinite(daily) && daily >= 0 ? daily : 0;

  const enabled = {} as Record<RecipeIngredientId, boolean>;
  const enabledList: RecipeIngredientId[] = [];
  for (const id of ALL_RECIPE_INGREDIENT_IDS) {
    const spec = RECIPE_INGREDIENTS[id];
    const permitted = configured && (allowAll || allowTokens.has(id));
    const budgetOk = dailyUsd === null || dailyUsd >= spec.maxCostUsd;
    const ok = Boolean(permitted && budgetOk);
    enabled[id] = ok;
    if (ok) enabledList.push(id);
  }

  return {
    configured,
    dailyUsd,
    cacheTtlMs,
    enabled,
    enabledList,
  };
}

function stableCacheKey(ingredientId: RecipeIngredientId, params: Record<string, unknown>): string {
  const keys = Object.keys(params).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of keys) {
    const v = params[k];
    if (v !== undefined) normalized[k] = v;
  }
  const digest = createHash('sha256')
    .update(ingredientId)
    .update(':')
    .update(JSON.stringify(normalized))
    .digest('hex')
    .slice(0, 32);
  return `${ingredientId}:${digest}`;
}

function sanitizeParams(
  spec: RecipeIngredientSpec,
  rawParams: IngredientParams,
): {
  queryParams?: Record<string, string | number | boolean | string[]>;
  body?: Record<string, unknown>;
  canonical: Record<string, unknown>;
} {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawParams)) {
    if (v === undefined) continue;
    // Never allow callers or helper wrappers to spoof locked route or max_cost_usd.
    if (k === 'route' || k === 'max_cost_usd' || k === 'preferQuality') continue;
    clean[k] = v;
  }

  if (spec.maxLimit !== undefined) {
    const rawLimit = Number(clean.limit);
    clean.limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), spec.maxLimit) : spec.maxLimit;
  }

  if (spec.inputMode === 'queryParams') {
    const queryParams: Record<string, string | number | boolean | string[]> = {};
    for (const [k, v] of Object.entries(clean)) {
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        (Array.isArray(v) && v.every((item) => typeof item === 'string'))
      ) {
        queryParams[k] = v;
      }
    }
    return { queryParams, canonical: queryParams };
  }

  const body: Record<string, unknown> = { ...clean };
  if (spec.lockedRoute) {
    body.route = spec.lockedRoute;
    body.max_cost_usd = spec.maxCostUsd;
  }
  return { body, canonical: body };
}

export class RecipeUpstreamError extends DomainNotFoundError {
  constructor(message: string, code: 'UPSTREAM_UNAVAILABLE' | 'BUDGET_GUARD_EXCEEDED' = 'UPSTREAM_UNAVAILABLE') {
    super(code, message, 503);
  }
}

/**
 * Production Monid ingredient runner with UTC-day budget guard, circuit breaker,
 * locked `anyapi` routes, bounded concurrency, strict settled cost verification,
 * and fail-closed unresolved-charge protection.
 */
export function createMonidRecipeRunner(options: {
  gateway: RecipeMonidGateway;
  apiKey: string;
  dailyUsd: number | null;
  allowed: Readonly<Record<RecipeIngredientId, boolean>>;
  cache?: BoundedTtlCache<RecipeCachedPayload>;
  maxConcurrent?: number;
}): RecipeIngredientRunner {
  const { gateway, apiKey, dailyUsd, allowed, cache } = options;
  const maxConcurrent = Math.max(1, Math.min(24, options.maxConcurrent ?? 12));
  if (!apiKey.trim() || (dailyUsd !== null && (!Number.isFinite(dailyUsd) || dailyUsd < 0))) {
    throw new Error('Invalid Monid recipe runner configuration.');
  }

  const circuitBreaker = gateway.createCircuitBreaker();
  let active = 0;
  let day = '';
  let budgetGuard: unknown;
  let stopped = false;

  const enabledIngredients = new Set<RecipeIngredientId>(
    ALL_RECIPE_INGREDIENT_IDS.filter((id) => Boolean(allowed[id])),
  );

  const runner: RecipeIngredientRunner = async (ingredientId, rawParams) => {
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[ingredientId];
    if (!spec || !allowed[ingredientId]) {
      throw new RecipeUpstreamError(
        `Live Monid ingredient "${ingredientId}" (${spec?.provider ?? 'unknown'}:${spec?.endpoint ?? ''}) is not enabled on this host.`,
      );
    }
    if (stopped) {
      throw new RecipeUpstreamError('Monid recipe runner halted after an unresolved upstream charge.');
    }

    const { queryParams, body, canonical } = sanitizeParams(spec, rawParams);
    const cacheKey = stableCacheKey(ingredientId, canonical);
    if (cache) {
      const hit = cache.get(cacheKey);
      if (hit) {
        return {
          ingredientId,
          provider: spec.provider,
          endpoint: spec.endpoint,
          route: spec.lockedRoute,
          value: hit.value,
          usd: 0,
          cached: true,
          fetchedAt: hit.fetchedAt,
        };
      }
    }

    if (active >= maxConcurrent) {
      throw new RecipeUpstreamError('Monid recipe runner concurrency ceiling reached.');
    }

    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) {
      budgetGuard = gateway.createBudgetGuard(dailyUsd ?? Number.POSITIVE_INFINITY);
      day = today;
    }

    active += 1;
    try {
      const result = await gateway.runMonidRest(
        {
          provider: spec.provider,
          endpoint: spec.endpoint,
          input: spec.inputMode === 'queryParams' ? { queryParams } : { body },
          maxCost: spec.maxCostUsd,
          estimatedCostUsd: spec.unitUsd,
          tag: `ucl-recipe-${ingredientId}`,
          bucketKey: randomUUID(),
        },
        {
          apiKey,
          budgetGuard,
          circuitBreaker,
          authorizedMaxCostUsd: spec.maxCostUsd,
          baseUrl: 'https://api.monid.ai',
          historyDir: false,
          fetchImpl: dataFetch(AbortSignal.timeout(spec.timeoutMs + 3_000), 2 * 1024 * 1024),
          timeoutMs: spec.timeoutMs,
          pollTimeoutMs: spec.timeoutMs,
          pollIntervalMs: 500,
          maxPollIntervalMs: 1_000,
        },
      );

      const attempt = result.attempts[0];
      const cost = result.raw?.cost;
      if (result.attempts.some((item) => item.unresolved)) {
        stopped = true;
      }

      const costValue = cost?.value;
      const validSettled =
        result.ok &&
        result.status === 'COMPLETED' &&
        result.attempts.length === 1 &&
        attempt?.unresolved === false &&
        Boolean(attempt.runId) &&
        attempt.status === 'COMPLETED' &&
        attempt.provider === spec.provider &&
        attempt.endpoint === spec.endpoint &&
        cost?.currency === 'USD' &&
        typeof costValue === 'number' &&
        Number.isFinite(costValue) &&
        costValue >= 0 &&
        costValue <= spec.maxCostUsd &&
        Math.abs(costValue - result.totalCostUsd) <= 1e-9 &&
        attempt.costUsd === costValue &&
        attempt.budgetChargedUsd === costValue;

      if (!validSettled) {
        if (result.status === 'COMPLETED') {
          stopped = true;
        }
        throw new RecipeUpstreamError(`Unverified or failed Monid ingredient response for "${ingredientId}".`);
      }

      const fetchedAt = new Date().toISOString();
      if (cache) {
        cache.set(cacheKey, { value: result.output, fetchedAt }, spec.defaultTtlMs);
      }

      return {
        ingredientId,
        provider: spec.provider,
        endpoint: spec.endpoint,
        route: spec.lockedRoute,
        value: result.output,
        usd: costValue,
        cached: false,
        fetchedAt,
      };
    } catch (err) {
      if (err instanceof RecipeUpstreamError) throw err;
      throw new RecipeUpstreamError(
        `Live Monid ingredient "${ingredientId}" failed: ${err instanceof Error ? err.message : 'upstream error'}`,
      );
    } finally {
      active -= 1;
    }
  };

  return Object.assign(runner, { enabledIngredients });
}

/**
 * Loads the operator-configured local Monid v3 gateway for flagship recipes.
 * Returns undefined when RECIPE_MONID_* is not explicitly enabled (fail-closed 503).
 */
export function configuredRecipeRunner(
  cache?: BoundedTtlCache<RecipeCachedPayload>,
  env: NodeJS.ProcessEnv = process.env,
): RecipeIngredientRunner | undefined {
  const policy = recipeSourcePolicy(env);
  if (!policy.configured || policy.enabledList.length === 0) {
    return undefined;
  }
  const modulePath = env.RECIPE_MONID_GATEWAY_PATH!.trim();
  const apiKey = env.RECIPE_MONID_API_KEY!.trim();
  let runnerPromise: Promise<RecipeIngredientRunner> | undefined;
  const enabledIngredients = new Set<RecipeIngredientId>(policy.enabledList);
  const runner: RecipeIngredientRunner = async (ingredientId, params) => {
    if (!runnerPromise) {
      runnerPromise = import(pathToFileURL(modulePath).href)
        .then((mod) =>
          createMonidRecipeRunner({
            gateway: mod as RecipeMonidGateway,
            apiKey,
            dailyUsd: policy.dailyUsd,
            allowed: policy.enabled,
            cache,
          }),
        )
        .catch((err) => {
          runnerPromise = undefined;
          throw new RecipeUpstreamError(
            `Failed to load configured Monid recipe gateway: ${err instanceof Error ? err.message : 'import error'}`,
          );
        });
    }
    return (await runnerPromise)(ingredientId, params);
  };
  return Object.assign(runner, { enabledIngredients });
}

export interface RecipeSourceReceipt {
  readonly source: string;
  readonly kind: 'monid' | 'official_live' | 'local_rules' | 'public_web';
  readonly status: 'OK' | 'CACHED' | 'UNAVAILABLE' | 'SKIPPED';
  readonly cost_usd: number;
  readonly fetched_at?: string;
  readonly route?: string;
  readonly note?: string;
}

export interface RecipeCallScope {
  /** Calls a Monid ingredient while enforcing the per-request upstream USD ceiling. */
  callMonid(
    ingredientId: RecipeIngredientId,
    params: IngredientParams,
    opts?: { required?: boolean; label?: string },
  ): Promise<RecipeIngredientCallResult | null>;
  /** Records a non-Monid source receipt (free official registry, DNS/RDAP, local rules, public web). */
  recordSource(receipt: RecipeSourceReceipt): void;
  readonly receipts: readonly RecipeSourceReceipt[];
  readonly upstreamCostUsd: number;
  readonly maxUpstreamCostUsd: number;
  readonly cacheHits: number;
}

/**
 * Per-request recipe execution scope with strict integer micro-USD budget accounting.
 * Guarantees worst-case upstream cost never exceeds `maxUpstreamCostUsd` (<= 25% of price).
 */
export function createRecipeCallScope(options: {
  runner?: RecipeIngredientRunner;
  cache?: BoundedTtlCache<RecipeCachedPayload>;
  maxUpstreamCostUsd: number;
}): RecipeCallScope {
  const { runner, cache, maxUpstreamCostUsd } = options;
  const maxMicroUsd = Math.round(maxUpstreamCostUsd * 1e6);
  let reservedMicroUsd = 0;
  let settledMicroUsd = 0;
  let cacheHits = 0;
  const receipts: RecipeSourceReceipt[] = [];

  return {
    async callMonid(ingredientId, params, opts) {
      const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[ingredientId];
      const label = opts?.label ?? `${spec.provider}:${spec.endpoint}`;
      const required = opts?.required ?? false;

      if (!runner) {
        receipts.push({
          source: label,
          kind: 'monid',
          status: 'UNAVAILABLE',
          cost_usd: 0,
          route: spec.lockedRoute,
          note: 'Monid recipe runner is not configured (set RECIPE_MONID_*).',
        });
        if (required) {
          throw new RecipeUpstreamError(
            `Required live data ingredient "${ingredientId}" (${label}) is not configured on this host. Zero credits charged.`,
          );
        }
        return null;
      }

      // Check local runtime cache first (allows cache-hit reuse even for injected test runners)
      const { canonical } = sanitizeParams(spec, params);
      const cacheKey = stableCacheKey(ingredientId, canonical);
      const cached = cache?.get(cacheKey);
      if (cached) {
        cacheHits += 1;
        receipts.push({
          source: label,
          kind: 'monid',
          status: 'CACHED',
          cost_usd: 0,
          fetched_at: cached.fetchedAt,
          route: spec.lockedRoute,
        });
        return {
          ingredientId,
          provider: spec.provider,
          endpoint: spec.endpoint,
          route: spec.lockedRoute,
          value: cached.value,
          usd: 0,
          cached: true,
          fetchedAt: cached.fetchedAt,
        };
      }

      const callCapMicroUsd = Math.round(spec.maxCostUsd * 1e6);
      if (reservedMicroUsd + callCapMicroUsd > maxMicroUsd) {
        receipts.push({
          source: label,
          kind: 'monid',
          status: 'SKIPPED',
          cost_usd: 0,
          route: spec.lockedRoute,
          note: `Skipped to preserve per-request upstream cap ($${maxUpstreamCostUsd.toFixed(4)}).`,
        });
        if (required) {
          throw new RecipeUpstreamError(
            `Per-request upstream cost ceiling ($${maxUpstreamCostUsd.toFixed(4)}) exceeded before calling "${ingredientId}".`,
            'BUDGET_GUARD_EXCEEDED',
          );
        }
        return null;
      }

      reservedMicroUsd += callCapMicroUsd;
      try {
        const res = await runner(ingredientId, params);
        if (!Number.isFinite(res.usd) || res.usd < 0 || res.usd > spec.maxCostUsd + 1e-9) {
          throw new RecipeUpstreamError(`Settled cost for "${ingredientId}" exceeded safety ceiling.`);
        }
        const actualMicro = Math.round(res.usd * 1e6);
        settledMicroUsd += actualMicro;
        reservedMicroUsd = reservedMicroUsd - callCapMicroUsd + actualMicro;
        if (res.cached) {
          cacheHits += 1;
        } else if (cache) {
          cache.set(cacheKey, { value: res.value, fetchedAt: res.fetchedAt }, spec.defaultTtlMs);
        }
        receipts.push({
          source: label,
          kind: 'monid',
          status: res.cached ? 'CACHED' : 'OK',
          cost_usd: Number(res.usd.toFixed(6)),
          fetched_at: res.fetchedAt,
          route: res.route ?? spec.lockedRoute,
        });
        return res;
      } catch (err) {
        reservedMicroUsd -= callCapMicroUsd;
        receipts.push({
          source: label,
          kind: 'monid',
          status: 'UNAVAILABLE',
          cost_usd: 0,
          route: spec.lockedRoute,
          note: 'Live source unavailable.',
        });
        if (required) {
          throw new RecipeUpstreamError(
            `Required live ingredient "${ingredientId}" is unavailable.`,
            err instanceof RecipeUpstreamError && err.code === 'BUDGET_GUARD_EXCEEDED' ? err.code : undefined,
          );
        }
        return null;
      }
    },
    recordSource(receipt) {
      receipts.push(receipt);
    },
    get receipts() {
      return receipts;
    },
    get upstreamCostUsd() {
      return Math.round(settledMicroUsd) / 1e6;
    },
    get maxUpstreamCostUsd() {
      return maxUpstreamCostUsd;
    },
    get cacheHits() {
      return cacheHits;
    },
  };
}
