import type { RecipeIngredientId } from './monid-recipes.js';

// Recognition at the transport boundary, before either cache or a billable receipt.
// These are observations, not request parameters. A recipe still has to establish
// entity, time, geography, units and sufficiency for the decision it publishes.
// A qualified field such as jobs.title is only valid in that named collection.
const observations = {
  amazon_product: 'price currentPrice buyBoxPrice priceAmount ratingsTotal inStock',
  amazon_search: 'price extractedPrice asin',
  amazon_offers: 'price offerPrice sellerName isBuyboxWinner',
  amazon_reviews: 'rating reviewText body reviews.text',
  alibaba1688_detail: 'price priceMin minPrice priceMax moq minOrderQuantity minQuantity',
  google_shopping: 'price extractedPrice gpcid',
  walmart_search: 'price currentPrice salePrice availabilityStatus gtin',
  linkedin_company: 'employeeCount staffCount employees industry website websiteUrl headquarters foundedYear',
  linkedin_jobs: 'jobId postedAt postedDate jobs.title companyName companyDomain',
  similarweb_overview: 'visits monthlyVisits estimatedMonthlyVisits globalRank bounceRate totalVisits',
  tendata_company_list: 'companyName exporterName importerName rows.name companies.name shipmentCount',
  tendata_row_count: 'total count rowCount totalRows',
  facebook_ads: 'isActive active pageName startDate linkUrl landingUrl adArchiveId creationTime ads.title ads.body',
  google_ads_company: 'advertiserName creativeId adUrl headline landingUrl firstShown ads.title',
  tiktok_ads: 'adId adTitle brandName firstShownUtc landingUrl ads.title',
  google_ads_serp: 'link adUrl displayLink ads.title',
  google_search: 'position link snippet organicResults.url',
  google_ai_overview: 'hasAiOverview text answer snippet aiOverview overviewText',
  chatgpt_ask: 'answer text markdown responseText content',
  ebay_accepted_offers: 'soldPrice price soldDate soldUtc',
  ebay_search: 'price extractedPrice currentPrice',
  reddit_search: 'posts.title posts.text selftext permalink score numComments',
  g2_profile: 'rating reviewCount reviewsCount vendorName reviewsUrl',
  app_store_product: 'releaseDate releaseVersion releaseNotes version rating',
  google_play_product: 'releaseDate version rating updated',
  google_play_reviews: 'rating reviewText reviewedVersion reviewDate snippet reviews.text',
  yelp_reviews: 'rating reviewText reviewId reviews.text',
  app_store_reviews: 'rating reviewText reviewedVersion reviewDate reviews.text',
  sec_insider_trading: 'transactions.type transactionDate transactionType insider insiderName filingUrl filingDate reportedDate',
  google_maps_reviews: 'rating reviewId reviewText reviews.text',
  google_patents: 'publicationNumber patentId patentNumber priorityDate publicationDate',
  google_patents_serper: 'publicationNumber patentId patentNumber priorityUtc publishedUtc',
  zillow_property: 'zestimate rentZestimate price livingArea propertyTaxRate',
  zillow_zestimate: 'zestimate rentZestimate',
  zillow_neighborhood: 'typicalHomeValue typicalRent zhvi zori oneYearChange medianRent',
  zillow_mortgage_rates: 'rate30YearFixed thirtyYearFixed fixed30Year',
  airbnb_search: 'price totalPrice pricePerNight nightlyRate',
  booking_search: 'price totalPrice pricePerNight nightlyRate hotelName',
  stockanalysis_stats: 'marketCap forwardPe peRatio profitMargin revenueGrowth shortInterestPct',
  nasdaq_financials: 'revenue netIncome freeCashFlow operatingMarginPct',
  marketbeat_analyst_ratings: 'buy buyCount consensus priceTarget sellCount holdCount rating',
  finviz_news_sentiment: 'sentiment sentimentScore',
  surf_pm_pairs: 'kalshiYes polymarketYes spreadPct yesPrice',
  surf_polymarket_markets: 'outcomePrices yesPrice volume liquidity marketId',
  surf_polymarket_smart_money: 'buyUsd sellUsd usdValue netFlowUsd wallets smartWalletsInvolved walletCount',
  blockrun_uma_markets: 'disputed question resolutionStatus marketId',
  xiaohongshu_search: 'likeCount likes collectCount commentCount noteId',
  douyin_product_search: 'priceCny price monthlySales sales',
  alibaba1688_search: 'priceCny price priceMin minPrice moq minOrderQuantity',
  scrapecreators_social_profiles: 'followers followerCount handle instagram youtube x expandedWebsiteUrls sameHandleCandidateUrls',
  scrapecreators_tiktok_videos: 'playCount diggCount shareCount commentCount',
  tiktok_shop_creator: 'soldCount unitsSold productId promotedProducts sales',
  tiktok_profile: 'followerCount followers heartCount verified videoCount',
  x_search_posts: 'tweets.text posts.text likes retweetCount favoriteCount',
  fundable_company: 'totalFundingUsd latestRound latestStage stage latestValuationUsd latestRoundDate employeeCount',
  dataforseo_domain_tech: 'analytics cdn cms crm ecommerce javascriptFrameworks paymentProcessors sales servers webDevelopment webServers technologies.name technologies.type',
  ahrefs_domain_rating: 'domainRating ahrefsRank',
  ahrefs_backlinks_stats: 'live liveRefdomains allTime allTimeRefdomains backlinks referringDomains',
  ahrefs_anchors: 'anchor refdomains',
  carfax_value: 'carfaxValue onePrice privatePartyValue retailValue tradeInValue listPrice',
  carfax_history: 'accidents hasAccidents fleetUse isFleet openRecalls ownerCount owners serviceRecordCount',
  carfax_listing: 'make model mileage price trim',
  edmunds_vehicle: 'make model mileage mpgCombined msrp fuelType',
  edmunds_inventory: 'price listPrice mileage',
  crexi_property_detail: 'areaSqft squareFeet price askingPrice rentPerSqft propertyType annualRentPerSqft rentPerSqftYr annualRentUsd',
  crexi_search: 'areaSqft squareFeet price askingPrice rentPerSqft propertyType annualRentPerSqft rentPerSqftYr annualRentUsd',
  census_query: 'medianHouseholdIncome totalPopulation medianGrossRent population',
  iqair_city: 'aqi aqiUs pm25 aqius',
  levels_company: 'vesting vestingSchedule headcount employeeCount',
  levels_salary_data: 'baseSalary medianBase medianTotalComp totalCompensation',
  levels_h1b_salaries: 'wage baseSalary salary',
  glassdoor_profile: 'rating overallRating reviewCount',
  indeed_company_reviews: 'rating ratingCompensation ratingJobSecurity ratingWorkLife reviews.text',
  aa_llm_leaderboard: 'intelligenceIndex codingIndex inputPrice outputPrice outputSpeed tokensPerSecond costPerTask',
  aa_cost_per_task: 'costPerTask costPerTaskUsd costUsd',
  lmarena_coding_models: 'elo score arenaScore',
  sec_13d_filings: 'filingDate eventDate filer accessionNumber',
  sec_hedge_fund_portfolio: 'shares marketValue portfolioWeight reportDate',
  congress_trades: 'disclosureDate filingDate politician transactionDate',
  defillama_emissions: 'unlockedPct emissions unlockDate nextUnlock',
  surf_project_detail: 'marketCapUsd fdvUsd revenue30dUsd fees30dUsd tvlUsd totalRaise fundingTotalUsd projectSlug',
  surf_defi_metrics: 'value revenue30dUsd holderRevenue30dUsd holderRevenue24hUsd fees30dUsd fees24hUsd holdersDistributionUsd',
  surf_tokenomics: 'value unlockedPct circulatingSupply totalSupply',
  twitter_mindshare: 'value mindsharePct change7dPct rank',
  clutch_company_profile: 'rating reviewCount reviewsCount hourlyRate minProjectSize yearFounded',
  clutch_company_reviews: 'rating summary reviews.text reviewText',
  trustpilot_review_summary: 'trustScore numberOfReviews reviewCount rating',
  gemini_ask: 'text answer markdown content',
  google_ai_mode: 'text answer markdown content',
  bing_ai_mode: 'text answer markdown content',
  velabreakout_company: 'growthRatio peerPercentile direction metric signals.summary',
  yc_company: 'batch teamSize launchedAt',
  wellfound_company: 'employees teamSize fundingTotal stage',
  stockanalysis_ipo_calendar: 'ipoDate priceRange marketCap ticker exchange',
  homes_for_rent: 'price rent rentPerMonth monthlyRent',
  aaa_gas_metro: 'regular premium diesel',
  douyin_live_product_search: 'priceCny price sales soldCount productId',
  douyin_product_detail: 'priceCny price sales rating soldCount',
  google_trends_interest: 'value extractedValue interest interestOverTime',
  youtube_search: 'videoId viewCount videoResults.url videoResults.title',
  youtube_transcript: 'text transcript snippet',
  youtube_comments: 'text comment comments.content',
  dataforseo_youtube_comments: 'comment commentText items.text',
  channel3_brands_search: 'brands.name brandName brandId',
  tiktok_hashtag_posts: 'playCount diggCount shareCount commentCount hashtagName',
  tiktok_trending_hashtags: 'hashtagName publishCnt viewCount',
  tikhub_creator_milestones: 'followerGrowthPct milestone followers followerCount',
  xiaohongshu_product_search: 'priceCny price sales productId soldCount',
  xiaohongshu_product_detail: 'priceCny price sales rating organicImpressions',
  xiaohongshu_reviews: 'content rating reviewText',
  taobao_search: 'priceCny price sales soldCount',
  g2_search_software: 'rating reviewCount reviewsCount vendorName productSlug results.slug',
  g2_alternatives: 'rating reviewCount alternatives.name',
  capterra_search_software: 'rating reviewCount reviewsCount vendorName',
  capterra_product_reviews: 'rating reviewText pros cons',
  serpapi_google_hotels: 'extractedLowest overallRating totalRate pricePerNight',
  ahrefs_keywords_overview: 'volume difficulty cpc searchVolume',
  dataforseo_app_store_reviews: 'reviewText rating reviewDate reviewTitle',
  dataforseo_google_play_reviews: 'reviewText rating reviewDate reviewTitle',
  hunterio_domain_search: 'acceptAll pattern emails.value emails.confidence',
  apollo_org_enrich: 'industry estimatedNumEmployees annualRevenuePrinted latestFundingStage totalFundingPrinted',
  linkedpulse_activity_check: 'active daysSinceLastActivity lastActivityDate',
  vaquill_us_statutes: 'citation inputCitation matchLevel resolved excerpt',
  exa_search: 'url text publishedDate',
  lob_address_verify: 'deliverability primaryLine dpvConfirmation dpvVacant',
  web3_career_company_jobs: 'jobId salary salaryMin salaryMax remote jobs.title',
  wellfound_company_jobs: 'compensation salaryMin salaryMax equityMaxPct remote jobs.title',
  builtin_search_jobs: 'salary salaryMin salaryMax workType jobs.title',
  fundmomentum_funds: 'closeDate fundSize fundSizeM lastCloseDate sizeUsd firmName',
  fundable_investor_search: 'dealCount focus stages investors.name',
  surf_fund_portfolio: 'amountUsd projectName isLead lead round',
  yc_partners: 'partners.name focus role',
  carfax_estimated_payment: 'apr downPayment loanAmount monthlyPayment termMonths',
  cars_search_listings: 'price mileage dealer',
  aaa_ev_charging_prices: 'avgKwhUsd evCostperkwh',
  aaa_state_price_details: 'regular midGrade premium diesel',
  aaa_state_gas_prices: 'regular premium diesel',
  twitter_user_sentiment: 'bullishPct bearishPct neutralPct sentimentScore',
  defillama_categories: 'protocols tvl downloadLink',
  strale_ssl_check: 'daysRemaining daysUntilExpiry hsts issuer protocol valid',
  strale_dns_lookup: 'a mx ns txt nsRecords hasDmarc hasSpf records.value',
  open_meteo_forecast: 'windSpeed10mMax precipitationSum temperature2mMax precipitationMm windMax',
  accuweather_get_weather: 'condition temperature temperatureC windKph humidity hasPrecipitation',
} satisfies Record<RecipeIngredientId, string>;

const fields = new Map(Object.entries(observations).map(([id, names]) => [id, new Set(names.toLowerCase().split(' '))]));
const containers = new Set((
  'data result results response payload output items rows list tasks body productResults productInfo buyBox offers reviews ' +
  'organicResults shoppingResults products listings jobs company companies ads snapshot aiOverview textBlocks posts ' +
  'patents articles pairs markets wallets notes profiles awemeList statistics stats user technologies metrics anchors transactions versionHistory holdings current ' +
  'rawData levels records models model endpoints performance pricing codingModels filings trades protocols tokenInfo ' +
  'funding rounds signals ipos upcoming metros videoResults transcript comments brands promotedProducts alternatives ' +
  'properties ratePerNight totalRate keywords emails organization verification section deliverabilityAnalysis funds ' +
  'investors investments partners evData states prices categories daily currentConditions tweets'
).toLowerCase().split(' '));

function scalar(v: unknown): boolean {
  return typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) ||
    (typeof v === 'string' && v.trim() !== '' && !/^(?:null|undefined|nan|n\/a|unknown)$/i.test(v.trim()));
}

export function hasIngredientEvidence(id: RecipeIngredientId, value: unknown): boolean {
  const accepted = fields.get(id)!;
  // Cap recursion, breadth and total work independently, also for injected runners.
  let remaining = 1024;
  function scan(node: unknown, parent: string, depth: number): boolean {
    if (depth > 10 || !node || typeof node !== 'object' || --remaining < 0) return false;
    if (Array.isArray(node)) {
      for (let i = 0; i < Math.min(32, node.length) && remaining > 0; i++) {
        if (scan(node[i], parent, depth + 1)) return true;
      }
      return false;
    }
    const row = node as Record<string, unknown>;
    if (row.ok === false || row.success === false || row.error ||
        (Array.isArray(row.errors) && row.errors.length) || row.found === false ||
        (typeof row.status === 'string' && /^(?:error|failed|failure|timeout|unavailable)$/i.test(row.status.trim())) ||
        (typeof row.status_code === 'number' && row.status_code >= 400 && row.status_code !== 20000)) return false;
    let width = 0;
    for (const key in row) {
      if (++width > 128 || --remaining < 0) break;
      if (key.length > 80 || !Object.hasOwn(row, key)) continue;
      const field = key.toLowerCase().replace(/[_-]/g, '');
      const v = row[key];
      if (id === 'defillama_categories' && parent === 'categories' && Array.isArray(v) &&
          v.slice(0, 32).some(slug => typeof slug === 'string' && slug.trim())) return true;
      const recognized = (id === 'defillama_categories' && parent === 'categories') || accepted.has(field) || accepted.has(parent + '.' + field);
      if (field === 'downloadlink' && !(typeof v === 'string' && v.startsWith('https://sfs.monid.ai/'))) continue;
      if (recognized && (scalar(v) || (Array.isArray(v) && v.slice(0, 32).some(scalar)))) return true;
      if (recognized && (field === 'price' || field === 'rating') && v && typeof v === 'object') {
        const metric = v as Record<string, unknown>;
        if (!metric.error && (scalar(metric.amount) || scalar(metric.value) || scalar(metric.rating_value))) return true;
      }
      if ((recognized || containers.has(field)) && scan(v, field, depth + 1)) return true;
    }
    return false;
  }
  return scan(value, '', 0);
}
