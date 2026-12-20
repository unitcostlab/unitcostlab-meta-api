# UnitCostLab Live-Data Recipes | Market Intel $0.15–$0.99

Connect to `/mcp/recipes` for 40 recipes ($0.15–$0.99 per result), or use `/mcp/recipes/<slug>` for one recipe. Each combines evidence about a specific product, company, market or query. Read the returned source receipts and coverage gaps before acting.

Source availability depends on operator configuration. Required sources must be available for a billable result. Some data tools use versioned official records or accept a prior snapshot for comparison.

Connect to `/mcp` for all 56 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "analyze_amazon_asin_profit_compliance",
  "payload": {
    "asin": "B0F3PQHWTZ",
    "amazon_domain": "amazon.com",
    "origin_country": "CN",
    "quantity": 500,
    "target_margin_pct": 25,
    "include_reviews": false
  }
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| R01 | `analyze_amazon_asin_profit_compliance` | `POST /v1/recipes/amazon-asin-profit-compliance` | 20 (`$0.20`) | Live Amazon ASIN sourcing audit: BuyBox offers, 2026 FBA fee cliff, US tariff stack, compliance & max FOB. Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). |
| R02 | `audit_company_live_due_diligence` | `POST /v1/recipes/company-live-due-diligence` | 25 (`$0.25`) | Live company & supplier due diligence: LinkedIn headcount/jobs, Similarweb traffic, customs & sanctions. Supply domain and/or company_name (optional country, include_trade_signals). |
| R03 | `audit_competitor_ads_and_landing` | `POST /v1/recipes/competitor-ad-and-landing-intel` | 20 (`$0.20`) | Live competitor ad spy (Meta/Google/TikTok) + longest-running hooks + landing-page offer drift audit. Supply brand_or_domain (optional country, platforms, verify_landing_pages). |
| R04 | `measure_geo_ai_search_visibility` | `POST /v1/recipes/geo-ai-search-visibility` | 25 (`$0.25`) | Live GEO / AI search visibility across Google SERP, AI Overview, ChatGPT citations & robots.txt blockers. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). |
| R05 | `price_collectible_live_market_bid` | `POST /v1/recipes/collectible-live-market-bid` | 15 (`$0.15`) | Live collectible eBay real accepted-offer comps, noise/grade filtering & max safe buy / counter-offer bid. Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). |
| R06 | `app_release_review_triage` | `POST /v1/recipes/app-release-review-triage` | 15 (`$0.15`) | App Store release regression, crash and billing complaints by version with optional Google Play reviews. Supply numeric Apple app_id and optionally google_play_id for Android. |
| R07 | `saas_renewal_churn_intel` | `POST /v1/recipes/saas-renewal-churn-intel` | 25 (`$0.25`) | Screen SaaS churn signals and find renewal negotiation leverage. Supply the vendor domain. |
| R08 | `sec_insider_filings_audit` | `POST /v1/recipes/sec-insider-filings-audit` | 25 (`$0.25`) | US SEC insider trading, Form 4 clusters, recent filings and sentiment. Supply one ticker or SEC CIK. |
| R09 | `retail_channel_arbitrage` | `POST /v1/recipes/retail-channel-arbitrage` | 20 (`$0.20`) | US retail arbitrage by UPC or model across Amazon, Walmart and Google Shopping with 1688 sourcing. Supply one UPC or exact model number. |
| R10 | `local_storefront_reputation` | `POST /v1/recipes/local-storefront-reputation` | 15 (`$0.15`) | Google Maps and Yelp branch review spikes, owner replies and holiday opening hours. Supply Google Maps place_id. Add yelp_place_id or the branch URL, name and date for hours. |
| R11 | `patent_prior_art_landscape` | `POST /v1/recipes/patent-prior-art-landscape` | 20 (`$0.20`) | Patent prior art search, claim terms, CPC clusters and academic overlap. Supply invention keywords or a publication number, optionally a patent office. |
| R12 | `hiring_funding_velocity` | `POST /v1/recipes/hiring-funding-velocity` | 20 (`$0.20`) | Screen hiring acceleration and recent SEC Form D sales by employer domain. Supply the company domain. |
| R13 | `underwrite_us_str_vs_ltr_property` | `POST /v1/recipes/us-str-vs-ltr-property-underwrite` | 75 (`$0.75`) | Underwrite US residential property STR Airbnb cash flow vs Zillow long-term rent and live mortgage PITI. Requires numeric Zillow zpid and location (city/state or ZIP). |
| R14 | `audit_us_equity_altdata_divergence` | `POST /v1/recipes/us-equity-altdata-divergence` | 99 (`$0.99`) | Detect divergence between Wall Street equity consensus and live insider trading, web traffic, hiring and social alt-data. Requires US stock ticker (plus optional domain, company_name and exchange). |
| R15 | `audit_prediction_market_alpha` | `POST /v1/recipes/prediction-market-alpha-audit` | 50 (`$0.50`) | Audit Polymarket and Kalshi cross-venue arbitrage spreads, smart-money wallet flow and UMA resolution rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. |
| R16 | `scan_cn_to_global_product_arbitrage` | `POST /v1/recipes/cn-to-global-product-arbitrage` | 50 (`$0.50`) | Discover cross-border arbitrage gaps between China Xiaohongshu/Douyin/1688 trends and overseas retail supply. Requires cn_keyword (Chinese term) and en_keyword (English term). |
| R17 | `audit_creator_sponsorship_roi` | `POST /v1/recipes/creator-sponsorship-roi-audit` | 40 (`$0.40`) | Audit TikTok creator authenticity, cross-platform reach, TikTok Shop sales and fair sponsorship CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). |
| R18 | `build_b2b_account_attack_brief` | `POST /v1/recipes/b2b-account-attack-brief` | 60 (`$0.60`) | Build an outbound B2B enterprise account brief from tech stack, funding, hiring departments and G2 sentiment. Requires company domain (optional company_name and product_pitch_category). |
| R19 | `audit_domain_acquisition_risk` | `POST /v1/recipes/domain-acquisition-risk-audit` | 50 (`$0.50`) | Audit domain acquisition value, SEO de-indexation penalty, PBN link decay and spam anchor risk. Requires target domain (optional asking_price_usd and include_anchors). |
| R20 | `audit_used_car_value_and_recalls` | `POST /v1/recipes/used-car-true-value-recall-audit` | 40 (`$0.40`) | Audit a US used car VIN across CARFAX value/history, Edmunds comps and NHTSA safety recalls. Requires a 17-character vin (optional asking_price_usd and 5-digit zip). |
| R21 | `score_cre_retail_site_selection` | `POST /v1/recipes/cre-retail-site-selection-score` | 85 (`$0.85`) | Score a US commercial retail location using Crexi comps, Census ACS demographics and Zillow neighborhood wealth. Requires city_state and state_code (optional annual_rent_usd, sqft). |
| R22 | `audit_employer_offer_truth` | `POST /v1/recipes/employer-offer-truth-audit` | 45 (`$0.45`) | Audit a tech employer job offer against Levels.fyi bands, H-1B wages and employee morale reviews. Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). |
| R23 | `route_llm_cost_quality_pareto` | `POST /v1/recipes/llm-model-cost-quality-router` | 40 (`$0.40`) | Compute the live LLM API cost-quality-latency Pareto frontier across Artificial Analysis and LMArena. Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). |
| R24 | `scan_activist_13d_and_congress_flow` | `POST /v1/recipes/hedge-fund-activist-13d-radar` | 75 (`$0.75`) | Scan SEC 13D activist filings, US Congress STOCK Act trades and Form 4 insider convergence by ticker. Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). |
| R25 | `audit_defi_protocol_real_yield` | `POST /v1/recipes/defi-protocol-real-yield-audit` | 45 (`$0.45`) | Audit a DeFi protocol real revenue yield versus token unlock emissions and crypto social mindshare. Requires protocol slug/name (optional token_symbol, x_handle, chain). |
| R26 | `audit_b2b_agency_credibility` | `POST /v1/recipes/agency-vendor-credibility-audit` | 50 (`$0.50`) | Audit a B2B dev shop or marketing agency across Clutch, Trustpilot, Ahrefs DR, LinkedIn and RDAP age. Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). |
| R27 | `measure_multi_model_ai_brand_sov` | `POST /v1/recipes/multi-model-brand-share-of-voice` | 60 (`$0.60`) | Benchmark brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). |
| R28 | `audit_startup_breakout_diligence` | `POST /v1/recipes/startup-breakout-vc-diligence` | 75 (`$0.75`) | Run early-stage startup VC diligence across Vela Breakout, Y Combinator, Wellfound, Fundable and SimilarWeb. Requires domain and company_name (optional yc_slug, wellfound_slug). |
| R29 | `audit_ipo_s1_market_readiness` | `POST /v1/recipes/ipo-s1-market-readiness-brief` | 85 (`$0.85`) | Audit a pre-IPO issuer S-1 readiness against IPO calendar pricing, SimilarWeb demand and customer/employee reviews. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). |
| R30 | `score_us_neighborhood_relocation_cost` | `POST /v1/recipes/us-neighborhood-relocation-cost-index` | 50 (`$0.50`) | Score real US city relocation affordability and livability across Zillow, Homes.com, Census, AAA gas and IQAir. Requires city_state and state_code (optional household_income_usd, property_type). |
| R31 | `scan_douyin_live_to_tiktok_shop` | `POST /v1/recipes/douyin-live-trend-to-tiktok-shop` | 55 (`$0.55`) | Spot Douyin live-stream breakout SKUs, 1688 factory costs and US Google Trends demand for TikTok Shop. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). |
| R32 | `audit_youtube_sponsor_saturation` | `POST /v1/recipes/youtube-sponsored-ad-saturation` | 45 (`$0.45`) | Audit YouTube video transcript sponsor reads and viewer comment intent vs ad fatigue in a category. Requires category_query (optional brand_name, video_url, country). |
| R33 | `detect_brand_channel_price_leak` | `POST /v1/recipes/brand-counterfeit-channel-leak` | 50 (`$0.50`) | Detect brand MAP violations, unauthorized seller price leaks and 1688 counterfeit supply across retail channels. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). |
| R34 | `track_tiktok_viral_product_velocity` | `POST /v1/recipes/tiktok-viral-sound-product-velocity` | 40 (`$0.40`) | Track TikTok product hashtag post velocity, trending-board rank and Google Trends search spillover. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). |
| R35 | `audit_xiaohongshu_seeding_roi` | `POST /v1/recipes/xiaohongshu-seeding-roi-audit` | 45 (`$0.45`) | Audit Xiaohongshu note seeding ratio, buyer reviews and Taobao/Tmall price gaps for China consumer brands. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). |
| R36 | `xray_shopify_dtc_brand` | `POST /v1/recipes/shopify-dtc-brand-xray` | 60 (`$0.60`) | Run a full Shopify DTC brand X-ray combining traffic, Meta/Google/TikTok ads, tech stack, catalog and Trustpilot. Requires domain (optional brand_name, country). |
| R37 | `build_saas_switching_matrix` | `POST /v1/recipes/saas-category-switching-matrix` | 55 (`$0.55`) | Build a SaaS category switching matrix across G2 alternatives, Capterra reviews and Reddit migration threads. Requires product_name (optional g2_slug, capterra_product_id, capterra_slug). |
| R38 | `audit_china_factory_export_truth_deep` | `POST /v1/recipes/china-factory-export-truth-deep` | 85 (`$0.85`) | Verify a China factory via live Tendata customs exports, 1688 wholesale pricing, USCC checksum and DHS UFLPA/OFAC sanctions. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). |
| R39 | `audit_hotel_ota_pricing_and_risks` | `POST /v1/recipes/travel-hotel-pricing-parity-audit` | 35 (`$0.35`) | Compare hotel and short-term rental nightly pricing parity across Google Hotels, Booking and Airbnb plus complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). |
| R40 | `find_ai_resistant_seo_keyword_gaps` | `POST /v1/recipes/seo-content-moat-keyword-gap` | 55 (`$0.55`) | Identify AI-resistant, winnable SEO keyword gaps via Ahrefs volume/KD, Domain Rating, Google AI Overview and Trends. Requires domain and 1–3 keywords (optional country). |
| #1 | `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 (`$0.12`) | China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. |
| #3 | `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 (`$0.12`) | Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). |
| #4 | `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 (`$0.24`) | Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). |
| #5 | `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 (`$0.24`) | Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). |
| #10 | `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 (`$0.08`) | Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. |
| #11 | `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 (`$0.04`) | Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). |
| #12 | `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 (`$0.05`) | Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts. Supply baseline_products and current_products arrays (or authorized store_domain). |
| #13 | `diff_saas_pricing` | `POST /v1/saas-pricing-diff` | 5 (`$0.05`) | Compare SaaS renewal costs at the same usage and find the discount needed to stay on budget. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. |
| #14 | `verify_job_board_listing` | `POST /v1/job-board-verify` | 6 (`$0.06`) | Check a job ID, deadline and remote work limits against the employer’s official ATS feed. Supply official ATS board/company details, claimed title/ID, and optional applicant location. |
| #17 | `check_citation_freshness` | `POST /v1/citation-freshness-check` | 5 (`$0.05`) | Prioritize repairs for broken links, changed quotes and drifted figures across 1–10 web citations. Supply 1–10 URL or snapshot citations with optional quotes or figures. |
| #18 | `check_local_hours_holiday` | `POST /v1/local-hours-holiday-check` | 3 (`$0.03`) | Check whether a visit fits official store hours, split shifts, map conflicts and holidays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. |
| #23 | `academic_citation_integrity` | `POST /v1/academic-citation-integrity` | 5 (`$0.05`) | Audit academic DOIs and JATS proofs for retractions, errata, trials and press holds. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. |
| #25 | `eu_global_entity_kyb_graph` | `POST /v1/eu-global-entity-kyb-graph` | 8 (`$0.08`) | Verify EU/UK corporate payees via GLEIF LEI, parent lineage, VIES VAT and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. |
| #26 | `app_market_review_triage` | `POST /v1/app-market-review-triage` | 5 (`$0.05`) | Fetch iOS reviews by app ID or triage App Store and Google Play release complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. |
| #32 | `ai_site_readiness_audit` | `POST /v1/ai-site-readiness-audit` | 5 (`$0.05`) | Audit robots.txt, llms.txt, redirects, canonicals, sitemaps & JSON-LD for AI crawler readiness. Supply domain (plus live=true for public probes or an offline snapshot object). |
| #38 | `outdoor_event_weather_guard` | `POST /v1/outdoor-event-weather-guard` | 4 (`$0.04`) | Match US NWS weather alert polygons/UGC zones against outdoor event and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.03–$0.99, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
