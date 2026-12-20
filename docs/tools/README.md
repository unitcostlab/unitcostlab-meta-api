# UnitCostLab Tool Catalog — 62 standalone pages (v2.0.0)

[← Back to Main README](../../README.md) · [Live Interactive Portal](https://api.unitcostlab.com/tools) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json) · [Glama MCP](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api)

This catalog describes local contracts. Verify deployment, upstream availability and directory acceptance before use. A missing required feed returns HTTP 503 at zero charge.

## [Live-data recipes](../recipes/README.md) (40)

Use [the recipe MCP bundle](https://api.unitcostlab.com/mcp/recipes) or [the live-data OpenAPI](https://api.unitcostlab.com/openapi/live-data.json).

- [R01 Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Recipe](../recipes/amazon-asin-profit-compliance.md) · $0.20 · Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews).
- [R02 Company & Supplier Live Multi-Source Due Diligence Recipe](../recipes/company-live-due-diligence.md) · $0.25 · Supply domain and/or company_name (optional country, include_trade_signals).
- [R03 Competitor Live Ad Library & Landing-Page Offer Drift Recipe](../recipes/competitor-ad-and-landing-intel.md) · $0.20 · Supply brand_or_domain (optional country, platforms, verify_landing_pages).
- [R04 Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe](../recipes/geo-ai-search-visibility.md) · $0.25 · Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access).
- [R05 Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe](../recipes/collectible-live-market-bid.md) · $0.15 · Supply item_query (optional grade, exclude_terms, asking_price_usd, safety_margin_pct).
- [R06 Mobile App Release, Crash & Review Triage](../recipes/app-release-review-triage.md) · $0.15 · Supply numeric Apple app_id and optionally google_play_id for Android.
- [R07 SaaS Renewal Leverage and Churn Risk Signals](../recipes/saas-renewal-churn-intel.md) · $0.25 · Supply the vendor domain.
- [R08 SEC Insider Trading, Filings & Sentiment Audit](../recipes/sec-insider-filings-audit.md) · $0.25 · Supply one ticker or SEC CIK.
- [R09 US Retail Channel Arbitrage & Sourcing Benchmark](../recipes/retail-channel-arbitrage.md) · $0.20 · Supply one UPC or exact model number.
- [R10 Local Storefront Reputation, Hours & Review Inflection](../recipes/local-storefront-reputation.md) · $0.15 · Supply Google Maps place_id. Add yelp_place_id or the branch URL, name and date for hours.
- [R11 Patent Prior Art, Claims & Academic Overlap](../recipes/patent-prior-art-landscape.md) · $0.20 · Supply invention keywords or a publication number, optionally a patent office.
- [R12 Hiring Velocity and SEC Form D Funding Signals](../recipes/hiring-funding-velocity.md) · $0.20 · Supply the company domain.
- [R13 US Property STR vs LTR Cash-Flow Underwriting](../recipes/us-str-vs-ltr-property-underwrite.md) · $0.75 · Requires numeric Zillow zpid and location (city/state or ZIP).
- [R14 US Equity Wall Street vs Alt-Data Divergence Radar](../recipes/us-equity-altdata-divergence.md) · $0.99 · Requires US stock ticker (plus optional domain, company_name and exchange).
- [R15 Prediction Market Cross-Venue Arbitrage & Rule Risk Audit](../recipes/prediction-market-alpha-audit.md) · $0.50 · Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query.
- [R16 China Viral Trend to Global Retail Arbitrage Radar](../recipes/cn-to-global-product-arbitrage.md) · $0.50 · Requires cn_keyword (Chinese term) and en_keyword (English term).
- [R17 Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit](../recipes/creator-sponsorship-roi-audit.md) · $0.40 · Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd).
- [R18 B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)](../recipes/b2b-account-attack-brief.md) · $0.60 · Requires company domain (optional company_name and product_pitch_category).
- [R19 Domain Acquisition, SEO Penalty & PBN Risk Audit](../recipes/domain-acquisition-risk-audit.md) · $0.50 · Requires target domain (optional asking_price_usd and include_anchors).
- [R20 Used Car True Value, Dealer Markup & NHTSA Recall Audit](../recipes/used-car-true-value-recall-audit.md) · $0.40 · Requires a 17-character vin (optional asking_price_usd and 5-digit zip).
- [R21 Commercial Retail Site Selection & Demographic Underwriting](../recipes/cre-retail-site-selection-score.md) · $0.85 · Requires city_state and state_code (optional annual_rent_usd, sqft).
- [R22 Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit](../recipes/employer-offer-truth-audit.md) · $0.45 · Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd).
- [R23 Live LLM Cost-Quality-Latency Pareto Router](../recipes/llm-model-cost-quality-router.md) · $0.40 · Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use).
- [R24 Activist 13D/13F, Congressional Trades & Insider Convergence Radar](../recipes/hedge-fund-activist-13d-radar.md) · $0.75 · Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range).
- [R25 DeFi Protocol Real Yield vs Token Emission & Mindshare Audit](../recipes/defi-protocol-real-yield-audit.md) · $0.45 · Requires protocol slug/name (optional token_symbol, x_handle, chain).
- [R26 B2B Agency & Outsourcing Vendor Credibility Audit](../recipes/agency-vendor-credibility-audit.md) · $0.50 · Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd).
- [R27 Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)](../recipes/multi-model-brand-share-of-voice.md) · $0.60 · Requires prompt, brand and brand_domain (optional competitors, country).
- [R28 Early-Stage Startup Breakout & VC Diligence Pack](../recipes/startup-breakout-vc-diligence.md) · $0.75 · Requires domain and company_name (optional yc_slug, wellfound_slug).
- [R29 Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality](../recipes/ipo-s1-market-readiness-brief.md) · $0.85 · Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id).
- [R30 US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit](../recipes/us-neighborhood-relocation-cost-index.md) · $0.50 · Requires city_state and state_code (optional household_income_usd, property_type).
- [R31 Douyin Live Breakout to TikTok Shop Arbitrage Scanner](../recipes/douyin-live-trend-to-tiktok-shop.md) · $0.55 · Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle).
- [R32 YouTube Category Sponsor Ad Saturation & Audience Conversion Audit](../recipes/youtube-sponsored-ad-saturation.md) · $0.45 · Requires category_query (optional brand_name, video_url, country).
- [R33 Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit](../recipes/brand-counterfeit-channel-leak.md) · $0.50 · Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query).
- [R34 TikTok Viral Hashtag & Product Inflection Velocity Tracker](../recipes/tiktok-viral-sound-product-velocity.md) · $0.40 · Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id).
- [R35 Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit](../recipes/xiaohongshu-seeding-roi-audit.md) · $0.45 · Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only).
- [R36 Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)](../recipes/shopify-dtc-brand-xray.md) · $0.60 · Requires domain (optional brand_name, country).
- [R37 SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)](../recipes/saas-category-switching-matrix.md) · $0.55 · Requires product_name (optional g2_slug, capterra_product_id, capterra_slug).
- [R38 Deep China Factory Customs, 1688 & Sanctions Penetration Pack](../recipes/china-factory-export-truth-deep.md) · $0.85 · Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url).
- [R39 Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit](../recipes/travel-hotel-pricing-parity-audit.md) · $0.35 · Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id).
- [R40 AI-Resistant High-Value SEO Keyword Gap Blueprint](../recipes/seo-content-moat-keyword-gap.md) · $0.55 · Requires domain and 1–3 keywords (optional country).

## [Official data bases](https://api.unitcostlab.com/mcp/pack/data) (16)

67 built-in scenarios. These APIs use official data, versioned reference tables or public sources. Check the source and date in each result. Recorded Apify tasks for these tools: 24.

### Trade, Tariffs & Sourcing (3 APIs)

_US tariff schedules, import costs, China supplier checks and lab verification_

> **Dedicated Apify Store Actor:** [unitcostlab-trade-sourcing-mcp](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#1** | [China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | Sourcing agents, ERP pricing engines & US importers |
| **#4** | [China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | Procurement agents, risk officers & B2B sourcing platforms |
| **#5** | [UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | Marketplace gatekeepers, hardware importers & QA auditors |

### Compliance, Identity & Public Alerts (4 APIs)

_CPSC product checks, VAT and LEI records, employer ATS listings and US weather alerts_

> **Dedicated Apify Store Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#3** | [US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | Catalog QA pipelines, compliance teams & listing agents |
| **#14** | [Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) | `POST /v1/job-board-verify` | `verify_job_board_listing` | `6 cr` (`$0.06`) | Job aggregators, career agents, recruiting ops & market researchers |
| **#25** | [LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) | `POST /v1/eu-global-entity-kyb-graph` | `eu_global_entity_kyb_graph` | `8 cr` (`$0.08`) | Supplier onboarding and accounts payable teams |
| **#38** | [Venue weather alert overlap](./outdoor-event-weather-guard.md) | `POST /v1/outdoor-event-weather-guard` | `outdoor_event_weather_guard` | `4 cr` (`$0.04`) | US event operators and venue coordinators |

### Software, Mobile & Research (5 APIs)

_Package security, App Store reviews, web citations, academic DOIs and AI crawler access_

> **Dedicated Apify Store Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#11** | [npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | Coding agents, DevSecOps CI gates, engineering leads & legal reviewers |
| **#17** | [RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) | `POST /v1/citation-freshness-check` | `check_citation_freshness` | `5 cr` (`$0.05`) | AI research agents, RAG knowledge-base maintainers, editorial & compliance teams |
| **#23** | [Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) | `POST /v1/academic-citation-integrity` | `academic_citation_integrity` | `5 cr` (`$0.05`) | Review authors, editors and reference managers |
| **#26** | [App release review triage by region and platform](./app-market-review-triage.md) | `POST /v1/app-market-review-triage` | `app_market_review_triage` | `5 cr` (`$0.05`) | Mobile QA and app store teams |
| **#32** | [AI crawler and structured data readiness](./ai-site-readiness-audit.md) | `POST /v1/ai-site-readiness-audit` | `ai_site_readiness_audit` | `5 cr` (`$0.05`) | Web publishers and SEO teams |

### Market, Pricing & Business Identity (4 APIs)

_Shopify catalogs, SaaS pricing, vendor domains and store hours_

> **Dedicated Apify Store Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#10** | [B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | B2B buyers, marketplace trust & safety teams, procurement & compliance agents |
| **#12** | [Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | DTC brands, pricing agents, merchandising analysts & automated store trackers |
| **#13** | [SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) | `POST /v1/saas-pricing-diff` | `diff_saas_pricing` | `5 cr` (`$0.05`) | FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents |
| **#18** | [Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) | `POST /v1/local-hours-holiday-check` | `check_local_hours_holiday` | `3 cr` (`$0.03`) | Local directory QA teams, field logistics dispatchers & travel/concierge agents |

## Asynchronous Scheduled Monitors (6 Products · 11 Snapshot Scenarios)

> Mounted at [`GET https://api.unitcostlab.com/v1/monitors`](https://api.unitcostlab.com/v1/monitors) — prepaid Bearer API key only (`$0.00` on repeat claims and errors).

| # | Standalone Doc Page | Product Slug | Scenarios | Recipe run / snapshot | Target Audience |
| :-: | :--- | :--- | :---: | :---: | :--- |
| **M1** | [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) | `geo-vs-seo-visibility-monitor` | 2 | $0.25 / $0.12 | SEO agencies, editors and brand growth teams |
| **M2** | [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) | `funded-hiring-velocity-monitor` | 2 | $0.20 / $0.08 | Sales intelligence and government contracting teams |
| **M3** | [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) | `sec-rumor-earnings-clock` | 3 | $0.25 / $0.06 | Financial news desks, corporate researchers and investor relations teams |
| **M4** | [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) | `competitor-ad-angle-tracker` | 2 | $0.20 / $0.08 | Creative strategists and brand search teams |
| **M5** | [SaaS switch triggers](./saas-churn-trigger-digest.md) | `saas-churn-trigger-digest` | 1 | $0.25 / $0.08 | SaaS product and competitive research teams |
| **M6** | [Public disclosure timeline](./patent-prior-art-timeline.md) | `patent-prior-art-timeline` | 1 | $0.20 / $0.12 | R&D and patent search teams |
