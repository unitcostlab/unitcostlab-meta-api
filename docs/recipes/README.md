# UnitCostLab · 50 live-data recipes

[Supporting API reference](../tools/README.md) · [Recipe MCP](https://api.unitcostlab.com/mcp/recipes) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes.json)

Each request uses one identifier and optional filters. A valid result costs the listed price. Missing required sources and other errors cost $0.00. Verify deployment and source availability before use.

| ID | Recipe | Minimum input | Price |
|---|---|---|---:|
| R01 | [Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit](./amazon-asin-profit-compliance.md) | Supply a 10-char Amazon asin or product URL (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). | $0.20 |
| R02 | [Company & Supplier Live Multi-Source Due Diligence Dossier](./company-live-due-diligence.md) | Supply domain and/or company_name (optional country, include_trade_signals). | $0.25 |
| R03 | [Competitor Live Ad Library & Landing-Page Offer Drift Audit](./competitor-ad-and-landing-intel.md) | Supply brand_or_domain (optional country, platforms, verify_landing_pages). | $0.20 |
| R04 | [Live Google SERP, AI Overview & ChatGPT GEO Visibility](./geo-ai-search-visibility.md) | Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). | $0.25 |
| R05 | [Collectible Live eBay Accepted-Offer Comps & Max Safe Bid](./collectible-live-market-bid.md) | Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct). | $0.15 |
| R06 | [Mobile App Release, Crash & Review Triage](./app-release-review-triage.md) | Supply numeric Apple app_id or app_name, and optionally google_play_id for Android. | $0.15 |
| R07 | [SaaS Renewal Leverage and Churn Risk Signals](./saas-renewal-churn-intel.md) | Supply the vendor domain. | $0.25 |
| R08 | [SEC Insider Trading, Filings & Sentiment Audit](./sec-insider-filings-audit.md) | Supply one ticker or SEC CIK. | $0.25 |
| R09 | [US Retail Channel Arbitrage & Sourcing Benchmark](./retail-channel-arbitrage.md) | Supply one UPC/GTIN, exact model number, or Amazon product URL. | $0.20 |
| R10 | [Local Storefront Reputation, Hours & Review Inflection](./local-storefront-reputation.md) | Supply Google Maps place_id (or store_name + city) and optionally yelp_place_id or official_url + business_name + target_date. | $0.15 |
| R11 | [Patent Prior Art, Claims & Academic Overlap](./patent-prior-art-landscape.md) | Supply invention keywords or a publication number, optionally a patent office. | $0.20 |
| R12 | [Hiring Velocity and SEC Form D Funding Signals](./hiring-funding-velocity.md) | Supply the company domain. | $0.20 |
| R13 | [US Property STR vs LTR Cash-Flow Underwriting](./us-str-vs-ltr-property-underwrite.md) | Requires Zillow zpid (or Zillow listing URL) and location (city/state or ZIP). | $0.75 |
| R14 | [US Equity Wall Street vs Alt-Data Divergence Radar](./us-equity-altdata-divergence.md) | Requires US stock ticker (plus optional domain, company_name and exchange). | $0.99 |
| R15 | [Prediction Market Cross-Venue Arbitrage & Rule Risk Audit](./prediction-market-alpha-audit.md) | Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. | $0.50 |
| R16 | [China Viral Trend to Global Retail Arbitrage Radar](./cn-to-global-product-arbitrage.md) | Requires cn_keyword (Chinese term) and en_keyword (English term). | $0.50 |
| R17 | [Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit](./creator-sponsorship-roi-audit.md) | Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). | $0.40 |
| R18 | [B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)](./b2b-account-attack-brief.md) | Requires company domain (optional company_name and product_pitch_category). | $0.60 |
| R19 | [Domain Acquisition, SEO Penalty & PBN Risk Audit](./domain-acquisition-risk-audit.md) | Requires target domain (optional asking_price_usd and include_anchors). | $0.50 |
| R20 | [Used Car True Value, Dealer Markup & NHTSA Recall Audit](./used-car-true-value-recall-audit.md) | Requires a 17-character vin (optional asking_price_usd and 5-digit zip). | $0.40 |
| R21 | [Commercial Retail Site Selection & Demographic Underwriting](./cre-retail-site-selection-score.md) | Requires city_state and state_code (optional annual_rent_usd, sqft). | $0.85 |
| R22 | [Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit](./employer-offer-truth-audit.md) | Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). | $0.45 |
| R23 | [Live LLM Cost-Quality-Latency Pareto Router](./llm-model-cost-quality-router.md) | Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). | $0.40 |
| R24 | [Activist 13D/13F, Congressional Trades & Insider Convergence Radar](./hedge-fund-activist-13d-radar.md) | Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). | $0.75 |
| R25 | [DeFi Protocol Real Yield vs Token Emission & Mindshare Audit](./defi-protocol-real-yield-audit.md) | Requires protocol slug/name (optional token_symbol, x_handle, chain). | $0.45 |
| R26 | [B2B Agency & Outsourcing Vendor Credibility Audit](./agency-vendor-credibility-audit.md) | Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). | $0.50 |
| R27 | [Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)](./multi-model-brand-share-of-voice.md) | Requires prompt, brand and brand_domain (optional competitors, country). | $0.60 |
| R28 | [Early-Stage Startup Breakout & VC Diligence Pack](./startup-breakout-vc-diligence.md) | Requires domain and company_name (optional yc_slug, wellfound_slug). | $0.75 |
| R29 | [Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality](./ipo-s1-market-readiness-brief.md) | Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). | $0.85 |
| R30 | [US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit](./us-neighborhood-relocation-cost-index.md) | Requires city_state and state_code (optional household_income_usd, property_type). | $0.50 |
| R31 | [Douyin Live Breakout to TikTok Shop Arbitrage Scanner](./douyin-live-trend-to-tiktok-shop.md) | Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). | $0.55 |
| R32 | [YouTube Category Sponsor Ad Saturation & Audience Conversion Audit](./youtube-sponsored-ad-saturation.md) | Requires category_query (optional brand_name, video_url, country). | $0.45 |
| R33 | [Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit](./brand-counterfeit-channel-leak.md) | Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). | $0.50 |
| R34 | [TikTok Viral Hashtag & Product Inflection Velocity Tracker](./tiktok-viral-sound-product-velocity.md) | Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). | $0.40 |
| R35 | [Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit](./xiaohongshu-seeding-roi-audit.md) | Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). | $0.45 |
| R36 | [Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)](./shopify-dtc-brand-xray.md) | Requires domain (optional brand_name, country). | $0.60 |
| R37 | [SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)](./saas-category-switching-matrix.md) | Requires product_name (optional g2_slug, capterra_product_id, capterra_slug). | $0.55 |
| R38 | [Deep China Factory Customs, 1688 & Sanctions Penetration Pack](./china-factory-export-truth-deep.md) | Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). | $0.85 |
| R39 | [Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit](./travel-hotel-pricing-parity-audit.md) | Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). | $0.35 |
| R40 | [AI-Resistant High-Value SEO Keyword Gap Blueprint](./seo-content-moat-keyword-gap.md) | Requires domain and 1–3 keywords (optional country). | $0.55 |
| R41 | [B2B Org Mail-Pattern, Activity & Funding Reachability Pack](./b2b-decision-maker-verify-pack.md) | Requires root domain (optional company_name, department, linkedin_profile_url). | $0.65 |
| R42 | [US Federal/State Statute & Live Recall Compliance Brief](./us-statute-industry-compliance-brief.md) | Requires product_or_topic (citations auto-inferred if omitted; optional citations, state, agency_focus). | $0.55 |
| R43 | [US Merchant Physical Address & Shell-Company Fraud Shield](./us-address-business-fraud-shield.md) | Requires business_name, domain, and single-line US address (or primary_line/city/state/zip_code). | $0.40 |
| R44 | [Web3 & AI Engineering Compensation & Hiring Health Radar](./web3-talent-compensation-radar.md) | Requires company_slug and role_query (optional github_org, location). | $0.45 |
| R45 | [VC Fund Dry Powder, Recent Deals & Thesis Fit Radar](./vc-fund-dry-powder-thesis-radar.md) | Requires investor_name (optional stage, industry, country, closed_since). | $0.75 |
| R46 | [US Auto Lease vs Buy 36-Month Total Cost Underwriter](./auto-fleet-lease-vs-buy-tco.md) | Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain). | $0.40 |
| R47 | [Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector](./crypto-narrative-mindshare-vs-tvl.md) | Requires protocol slug and x_handle (optional DeFi category). | $0.50 |
| R48 | [Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit](./enterprise-cyber-supplychain-exposure.md) | Requires enterprise domain (optional up to 3 npm_packages). | $0.55 |
| R49 | [Podcast, Long-Form Video & Newsletter Sponsor Fit Audit](./podcast-newsletter-sponsor-fit.md) | Requires creator_name and handle. Add sample_youtube_url and sponsor_category for fit. | $0.40 |
| R50 | [Global Freight Hub Weather, Fuel & Tariff Disruption Radar](./global-commodity-freight-weather-risk.md) | Requires hub_city (optional us_state_code, hs_code, commodity_keyword). | $0.50 |
