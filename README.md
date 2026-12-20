# UnitCostLab · Live-data recipes

Give an agent a product ID, domain, ticker, VIN, Zillow ZPID or research question. Choose one of **50 live-data recipes** for a decision report with sources, prices and limitations. Each recipe has one guide below.

```sh
claude mcp add --transport http unitcostlab https://api.unitcostlab.com/mcp/recipes
```

[Check availability and examples](https://api.unitcostlab.com/v1/recipes) · [All 50 recipe guides](docs/recipes/README.md) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi/live-data.json) · [Technical reference](docs/tools/README.md) · [Monitor API](https://api.unitcostlab.com/v1/monitors)

## Choose a recipe (50 live-data recipes)

| ID | Decision and evidence | Minimum input | Price per success |
|---|---|---|---:|
| R01 | [Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Recipe](docs/recipes/amazon-asin-profit-compliance.md) | `asin` | $0.20 |
| R02 | [Company & Supplier Live Multi-Source Due Diligence Recipe](docs/recipes/company-live-due-diligence.md) | `domain` or `company_name` | $0.25 |
| R03 | [Competitor Live Ad Library & Landing-Page Offer Drift Recipe](docs/recipes/competitor-ad-and-landing-intel.md) | `brand_or_domain` | $0.20 |
| R04 | [Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe](docs/recipes/geo-ai-search-visibility.md) | `brand_domain`, `queries` | $0.25 |
| R05 | [Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe](docs/recipes/collectible-live-market-bid.md) | `item_query` | $0.15 |
| R06 | [Mobile App Release, Crash & Review Triage](docs/recipes/app-release-review-triage.md) | `app_id` | $0.15 |
| R07 | [SaaS Renewal Leverage and Churn Risk Signals](docs/recipes/saas-renewal-churn-intel.md) | `domain` | $0.25 |
| R08 | [SEC Insider Trading, Filings & Sentiment Audit](docs/recipes/sec-insider-filings-audit.md) | `ticker` or `cik` | $0.25 |
| R09 | [US Retail Channel Arbitrage & Sourcing Benchmark](docs/recipes/retail-channel-arbitrage.md) | `upc_or_model` | $0.20 |
| R10 | [Local Storefront Reputation, Hours & Review Inflection](docs/recipes/local-storefront-reputation.md) | `place_id` | $0.15 |
| R11 | [Patent Prior Art, Claims & Academic Overlap](docs/recipes/patent-prior-art-landscape.md) | `query` | $0.20 |
| R12 | [Hiring Velocity and SEC Form D Funding Signals](docs/recipes/hiring-funding-velocity.md) | `domain` | $0.20 |
| R13 | [US Property STR vs LTR Cash-Flow Underwriting](docs/recipes/us-str-vs-ltr-property-underwrite.md) | `zpid`, `location` | $0.75 |
| R14 | [US Equity Wall Street vs Alt-Data Divergence Radar](docs/recipes/us-equity-altdata-divergence.md) | `ticker` | $0.99 |
| R15 | [Prediction Market Cross-Venue Arbitrage & Rule Risk Audit](docs/recipes/prediction-market-alpha-audit.md) | `market_slug` / `query` | $0.50 |
| R16 | [China Viral Trend to Global Retail Arbitrage Radar](docs/recipes/cn-to-global-product-arbitrage.md) | `cn_keyword`, `en_keyword` | $0.50 |
| R17 | [Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit](docs/recipes/creator-sponsorship-roi-audit.md) | `handle` | $0.40 |
| R18 | [B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)](docs/recipes/b2b-account-attack-brief.md) | `domain` | $0.60 |
| R19 | [Domain Acquisition, SEO Penalty & PBN Risk Audit](docs/recipes/domain-acquisition-risk-audit.md) | `domain` | $0.50 |
| R20 | [Used Car True Value, Dealer Markup & NHTSA Recall Audit](docs/recipes/used-car-true-value-recall-audit.md) | `vin` | $0.40 |
| R21 | [Commercial Retail Site Selection & Demographic Underwriting](docs/recipes/cre-retail-site-selection-score.md) | `city_state`, `state_code` | $0.85 |
| R22 | [Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit](docs/recipes/employer-offer-truth-audit.md) | `company_slug`, `company_name` | $0.45 |
| R23 | [Live LLM Cost-Quality-Latency Pareto Router](docs/recipes/llm-model-cost-quality-router.md) | `workload` | $0.40 |
| R24 | [Activist 13D/13F, Congressional Trades & Insider Convergence Radar](docs/recipes/hedge-fund-activist-13d-radar.md) | `ticker` | $0.75 |
| R25 | [DeFi Protocol Real Yield vs Token Emission & Mindshare Audit](docs/recipes/defi-protocol-real-yield-audit.md) | `protocol` | $0.45 |
| R26 | [B2B Agency & Outsourcing Vendor Credibility Audit](docs/recipes/agency-vendor-credibility-audit.md) | `clutch_slug`, `domain` | $0.50 |
| R27 | [Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)](docs/recipes/multi-model-brand-share-of-voice.md) | `prompt`, `brand`, `brand_domain` | $0.60 |
| R28 | [Early-Stage Startup Breakout & VC Diligence Pack](docs/recipes/startup-breakout-vc-diligence.md) | `domain`, `company_name` | $0.75 |
| R29 | [Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality](docs/recipes/ipo-s1-market-readiness-brief.md) | `company_name`, `domain` | $0.85 |
| R30 | [US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit](docs/recipes/us-neighborhood-relocation-cost-index.md) | `city_state`, `state_code` | $0.50 |
| R31 | [Douyin Live Breakout to TikTok Shop Arbitrage Scanner](docs/recipes/douyin-live-trend-to-tiktok-shop.md) | `cn_keyword`, `en_keyword` | $0.55 |
| R32 | [YouTube Category Sponsor Ad Saturation & Audience Conversion Audit](docs/recipes/youtube-sponsored-ad-saturation.md) | `category_query` | $0.45 |
| R33 | [Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit](docs/recipes/brand-counterfeit-channel-leak.md) | `brand_name`, `product_query`, `map_price_usd` | $0.50 |
| R34 | [TikTok Viral Hashtag & Product Inflection Velocity Tracker](docs/recipes/tiktok-viral-sound-product-velocity.md) | `hashtag`, `product_keyword` | $0.40 |
| R35 | [Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit](docs/recipes/xiaohongshu-seeding-roi-audit.md) | `keyword` | $0.45 |
| R36 | [Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)](docs/recipes/shopify-dtc-brand-xray.md) | `domain` | $0.60 |
| R37 | [SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)](docs/recipes/saas-category-switching-matrix.md) | `product_name` | $0.55 |
| R38 | [Deep China Factory Customs, 1688 & Sanctions Penetration Pack](docs/recipes/china-factory-export-truth-deep.md) | `supplier_name`, `product_keyword_cn` | $0.85 |
| R39 | [Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit](docs/recipes/travel-hotel-pricing-parity-audit.md) | `destination_or_hotel`, `check_in`, `check_out` | $0.35 |
| R40 | [AI-Resistant High-Value SEO Keyword Gap Blueprint](docs/recipes/seo-content-moat-keyword-gap.md) | `domain`, `keywords` | $0.55 |
| R41 | [B2B Decision-Maker Reachability, Org Enrichment & Funding Pack](docs/recipes/b2b-decision-maker-verify-pack.md) | `domain` | $0.65 |
| R42 | [US Federal/State Statute Resolution & Enforcement Brief](docs/recipes/us-statute-industry-compliance-brief.md) | `citations`, `industry_topic` | $0.55 |
| R43 | [US Business Physical Address, CMRA & Shell-Company Fraud Shield](docs/recipes/us-address-business-fraud-shield.md) | `primary_line`, `city`, `state`, `zip_code` | $0.40 |
| R44 | [Web3 & Tech Talent Hiring & Compensation Radar](docs/recipes/web3-talent-compensation-radar.md) | `company_slug`, `company_name` | $0.45 |
| R45 | [VC Fund Dry Powder, Recent Closes & Thesis Match Radar](docs/recipes/vc-fund-dry-powder-thesis-radar.md) | `sector_keyword` | $0.75 |
| R46 | [Auto Fleet 36-Month Lease vs Buy True TCO Underwriter](docs/recipes/auto-fleet-lease-vs-buy-tco.md) | `vin`, `state_code` | $0.40 |
| R47 | [Crypto Narrative Mindshare vs On-Chain TVL Bubble Detector](docs/recipes/crypto-narrative-mindshare-vs-tvl.md) | `protocol`, `twitter_handle` | $0.50 |
| R48 | [Enterprise External Tech Stack, TLS/DNS & Supply-Chain CVE Audit](docs/recipes/enterprise-cyber-supplychain-exposure.md) | `domain` | $0.55 |
| R49 | [Podcast & Newsletter Creator Sponsor-Fit & Ad-Saturation Audit](docs/recipes/podcast-newsletter-sponsor-fit.md) | `creator_name`, `creator_domain` | $0.40 |
| R50 | [Global Commodity Freight Hub Weather, Diesel & Tariff Risk Brief](docs/recipes/global-commodity-freight-weather-risk.md) | `hub_city`, `latitude`, `longitude` | $0.50 |

## Call the API

Discovery is free. Check each recipe’s `live_ready` flag at `GET /v1/recipes` before use. Required evidence unavailable returns `HTTP 503` and consumes **0 customer credits (`$0.00`)**. Review `sources` and `limitations` for missing optional evidence.

```sh
curl https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"workload":"coding","max_blended_usd_per_1m":5,"min_tokens_per_sec":60,"monthly_tokens_millions":250}'
```

The remote MCP collection at `/mcp` combines **50 recipes** and **[16 official/reference data APIs](docs/tools/README.md)** (66 tools total). Use `/mcp/recipes` for the 50 recipes, `/mcp/pack/data` for the 16 data APIs alone, or `/mcp/recipes/<slug>` for a single recipe. Use a prepaid key for paid MCP calls. REST also supports x402 Base Mainnet USDC where enabled. One credit has a list price of `$0.01`.

## Supporting data and monitoring

The **6 asynchronous monitors** (`GET /v1/monitors`) cover ads, search visibility, SaaS churn, filings, patents and hiring. Choose a scheduled recipe with an explicit credit budget or supply authorized snapshots. The prepaid account that created a job owns its reports.

## Develop and verify

Use Node.js 22.12+ and `npm ci`. Configure local paths using `.env.example`. Run `npm run sync:hts` for the USITC schedule and `npm run dev` for local development. Keep credentials out of source and generated artifacts. Without an explicitly enabled upstream, recipe discovery works and executions fail closed (`HTTP 503`, `$0.00`).

```sh
npm run matrix:export-apify
npm run matrix:export-distribution
npm run recipes:export
npm run docs:tools
npm run verify:release
```

Screening results require independent review for legal, tax, financial and safety decisions.
