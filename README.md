# UnitCostLab · Live-data recipes

Give an agent a product ID, domain, ticker, VIN, Zillow ZPID or research question. Choose one of **90 live-data recipes** for a decision report with sources, prices and limitations. Each recipe has one guide below.

```sh
# Recommended: connect a focused vertical pack (<15k tokens) or the free $0.00 catalog meta-router
claude mcp add --transport http unitcostlab-router https://api.unitcostlab.com/mcp/router
claude mcp add --transport http unitcostlab-ecommerce https://api.unitcostlab.com/mcp/recipes/pack/ecommerce-sourcing
# Or mount all 90 recipes at once:
claude mcp add --transport http unitcostlab https://api.unitcostlab.com/mcp/recipes
```

[Check availability and examples](https://api.unitcostlab.com/v1/recipes) · [Spearhead live case studies](docs/SPEARHEAD_CASE_STUDIES.md) · [All 90 recipe guides](docs/recipes/README.md) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi/live-data.json) · [Technical reference](docs/tools/README.md) · [Monitor API](https://api.unitcostlab.com/v1/monitors)

## Vertical MCP packs & free discovery

To keep agent tool-context overhead lean (-75% to -89% vs mounting all 90 tools at once), mount a vertical pack or start with the free `$0.00` zero-auth bilingual catalog router:

| Endpoint | Scope | Tools | Auth / Cost |
|---|---|---:|---|
| `/mcp/router` | Free EN/CN catalog search (`search_unitcostlab_recipes`) across all 90 recipes + 16 official APIs | 1 | Zero auth · `$0.00` |
| `/mcp/recipes/pack/ecommerce-sourcing` | E-Commerce, Amazon FBA & Cross-Border Sourcing | 18 | Prepaid key on paid calls |
| `/mcp/recipes/pack/equities-defi` | Equities, SEC Filings, Prediction Markets & DeFi Alpha | 21 | Prepaid key on paid calls |
| `/mcp/recipes/pack/b2b-revops` | B2B KYB Due Diligence, RevOps, SaaS & VC Intel | 13 | Prepaid key on paid calls |
| `/mcp/recipes/pack/seo-geo-creator` | SEO, AI Search (GEO), Paid Ads & Creator ROI | 14 | Prepaid key on paid calls |
| `/mcp/recipes/pack/realestate-local` | Real Estate, Local Storefronts, Auto Fleet, Travel & Freight | 14 | Prepaid key on paid calls |
| `/mcp/recipes/pack/tech-talent-ip` | Apps, AI Models, Cyber Exposure, Talent, Patents & Statutes | 10 | Prepaid key on paid calls |

Every recipe MCP endpoint also exposes free sanitized illustrative output previews via MCP resources (`resources/list` and `resources/read` on `unitcostlab://recipes/{slug}/sample`, `$0.00`).

## Live case studies, pre-wire combo & outcome calibration

- **[Spearhead Case Studies & Decision Playbook](docs/SPEARHEAD_CASE_STUDIES.md)**: Verified 50/50 live-data audit examples covering `R01`, `R38`, `R20`, `R08`, `R23`, Tier-2 commercial verifiers, and Wave 3/4 recipes.
- **`$1.05` Pre-Wire Amazon Sourcing + China Factory Combo (`R01` `$0.20` → `R38` `$0.85`)**: Ready-to-install [Agent Skill](ops/distribution/combos/skills/unitcostlab-amazon-factory-due-diligence/SKILL.md) and [n8n Workflow](ops/distribution/combos/n8n/amazon-sourcing-factory-audit-combo.workflow.json) with early-exit margin/compliance gates and payee/sanctions wire-hold checks.
- **90-Day Entity Memory & Free Outcome Loop (`$0.00`)**: Repeat audits on the same ASIN, supplier, VIN, ticker, or domain automatically return `meta.entity_history` (`STABLE`, `PRIOR_VETO_FLAGGED`, `VERDICT_FLIPPED`), and authenticated accounts can report real-world outcomes via `POST /v1/recipes/feedback` at zero charge.

## Choose a recipe (90 live-data recipes)

| ID | Decision and evidence | Minimum input | Price per success |
|---|---|---|---:|
| R01 | [Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit](docs/recipes/amazon-asin-profit-compliance.md) | `asin` (or Amazon URL) | $0.20 |
| R02 | [Company & Supplier Live Multi-Source Due Diligence Dossier](docs/recipes/company-live-due-diligence.md) | `domain` or `company_name` | $0.25 |
| R03 | [Competitor Live Ad Library & Landing-Page Offer Drift Audit](docs/recipes/competitor-ad-and-landing-intel.md) | `brand_or_domain` | $0.20 |
| R04 | [Live Google SERP, AI Overview & ChatGPT GEO Visibility](docs/recipes/geo-ai-search-visibility.md) | `brand_domain`, `queries` | $0.25 |
| R05 | [Collectible Live eBay Accepted-Offer Comps & Max Safe Bid](docs/recipes/collectible-live-market-bid.md) | `item_query` | $0.15 |
| R06 | [Mobile App Release, Crash & Review Triage](docs/recipes/app-release-review-triage.md) | `app_id` or `app_name` | $0.15 |
| R07 | [SaaS Renewal Leverage and Churn Risk Signals](docs/recipes/saas-renewal-churn-intel.md) | `domain` | $0.25 |
| R08 | [SEC Insider Trading, Filings & Sentiment Audit](docs/recipes/sec-insider-filings-audit.md) | `ticker` or `cik` | $0.25 |
| R09 | [US Retail Channel Arbitrage & Sourcing Benchmark](docs/recipes/retail-channel-arbitrage.md) | `upc_or_model` (or Amazon URL) | $0.20 |
| R10 | [Local Storefront Reputation, Hours & Review Inflection](docs/recipes/local-storefront-reputation.md) | `place_id` (or `store_name` + `city`) | $0.15 |
| R11 | [Patent Prior Art, Claims & Academic Overlap](docs/recipes/patent-prior-art-landscape.md) | `query` | $0.20 |
| R12 | [Hiring Velocity and SEC Form D Funding Signals](docs/recipes/hiring-funding-velocity.md) | `domain` | $0.20 |
| R13 | [US Property STR vs LTR Cash-Flow Underwriting](docs/recipes/us-str-vs-ltr-property-underwrite.md) | `zpid` (or Zillow URL), `location` | $0.75 |
| R14 | [US Equity Wall Street vs Alt-Data Divergence Radar](docs/recipes/us-equity-altdata-divergence.md) | `ticker` | $0.99 |
| R15 | [Prediction Market Cross-Venue Arbitrage & Rule Risk Audit](docs/recipes/prediction-market-alpha-audit.md) | `market_slug` / `query` / `category` | $0.50 |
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
| R41 | [B2B Org Mail-Pattern, Activity & Funding Reachability Pack](docs/recipes/b2b-decision-maker-verify-pack.md) | `domain` | $0.65 |
| R42 | [US Federal/State Statute & Live Recall Compliance Brief](docs/recipes/us-statute-industry-compliance-brief.md) | `product_or_topic` | $0.55 |
| R43 | [US Merchant Physical Address & Shell-Company Fraud Shield](docs/recipes/us-address-business-fraud-shield.md) | `business_name`, `domain`, `address` | $0.40 |
| R44 | [Web3 & AI Engineering Compensation & Hiring Health Radar](docs/recipes/web3-talent-compensation-radar.md) | `company_slug`, `role_query` | $0.45 |
| R45 | [VC Fund Dry Powder, Recent Deals & Thesis Fit Radar](docs/recipes/vc-fund-dry-powder-thesis-radar.md) | `investor_name` | $0.75 |
| R46 | [US Auto Lease vs Buy 36-Month Total Cost Underwriter](docs/recipes/auto-fleet-lease-vs-buy-tco.md) | `vin`, `state_code`, `zip` | $0.40 |
| R47 | [Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector](docs/recipes/crypto-narrative-mindshare-vs-tvl.md) | `protocol`, `x_handle` | $0.50 |
| R48 | [Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit](docs/recipes/enterprise-cyber-supplychain-exposure.md) | `domain` | $0.55 |
| R49 | [Podcast, Long-Form Video & Newsletter Sponsor Fit Audit](docs/recipes/podcast-newsletter-sponsor-fit.md) | `creator_name`, `handle` | $0.40 |
| R50 | [Global Freight Hub Weather, Fuel & Tariff Disruption Radar](docs/recipes/global-commodity-freight-weather-risk.md) | `hub_city` | $0.50 |
| R51 | [Supplier, Payee, Customs Exporter & Manufacturer 4-Role Match Pack](docs/recipes/supplier-payee-exporter-match.md) | `supplier_name`, `declared_payee_name`, `supplier_name_cn` | $0.95 |
| R52 | [Cross-Border Matched SKU Max-FOB Bid Ceiling & Freight Breakeven Pack](docs/recipes/cross-border-sku-bid-ceiling.md) | `asin_or_url`, `amazon_domain`, `origin_country` | $0.60 |
| R53 | [Point-in-Time Equity Disclosure vs Wall Street Expectation Divergence Pack](docs/recipes/equity-disclosure-expectation-divergence.md) | `ticker`, `lookback_days`, `include_congress` | $0.99 |
| R54 | [Biotech Clinical Trial, FDA Safety, SEC Cash Runway & Options Catalyst Audit](docs/recipes/biotech-fda-clinical-catalyst-audit.md) | `ticker`, `drug_name`, `sponsor_name` | $0.99 |
| R55 | [US Earnings Options Implied vs Realized Move & Short Squeeze Radar](docs/recipes/us-earnings-options-squeeze-radar.md) | `ticker`, `include_reddit_sentiment` | $0.79 |
| R56 | [US Domestic Manufacturer & Nearshoring Anti-Reseller Verification Pack](docs/recipes/us-domestic-factory-nearshore-audit.md) | `company_name`, `product_or_capability`, `us_address` | $0.85 |
| R57 | [DeFi Yield Decomposition, Stablecoin Depeg, Exploit & Exit-Liquidity Audit](docs/recipes/defi-yield-stablecoin-safety-audit.md) | `protocol_slug`, `stablecoin_symbol`, `chain` | $0.50 |
| R58 | [Steam Game Live CCU, Boxleiter Gross Revenue & Twitch Hype-to-Retention Audit](docs/recipes/steam-game-launch-retention-audit.md) | `steam_app_id`, `game_name`, `country` | $0.45 |
| R59 | [Open-Source & AI DevTool Launch Hype vs Real Adoption & Bus-Factor Audit](docs/recipes/oss-ai-launch-hype-vs-adoption-audit.md) | `github_owner`, `github_repo`, `npm_package` | $0.45 |
| R60 | [Flight True All-In Fare (Bag-Safe), Calendar Price Advice & FAA Disruption Audit](docs/recipes/flight-fare-true-cost-disruption-audit.md) | `origin`, `destination`, `departure_date` | $0.35 |
| R61 | [Winning Competitor Video Ad Library & Spoken 3-Second Hook Teardown](docs/recipes/winning-video-ad-hook-teardown.md) | `brand_or_keyword`, `country` | $0.50 |
| R62 | [Etsy Handmade Authenticity vs AliExpress/Temu/1688 Dropship Clone & Margin Audit](docs/recipes/etsy-handmade-vs-dropship-margin-audit.md) | `product_query`, `product_keyword_cn` | $0.40 |
| R63 | [Restaurant & SMB Foot-Traffic, Menu Pricing & Claimed Revenue Acquisition Audit](docs/recipes/restaurant-foot-traffic-acquisition-audit.md) | `restaurant_name`, `city_state`, `estimated_seats` | $0.55 |
| R64 | [Perpetual Futures Liquidation Cascade & Market Fragility Radar](docs/recipes/perp-liquidation-cascade-fragility-radar.md) | `symbol` | $0.85 |
| R65 | [Consumer Product Viral Hype vs Completed Resale Reality Falsifier](docs/recipes/consumer-hype-resale-falsifier.md) | `product_keyword` | $0.50 |
| R66 | [Prediction Market Cross-Venue No-Arbitrage Convex Hull & CLOB Depth Audit](docs/recipes/prediction-market-convex-arb-depth.md) | `query` | $0.75 |
| R67 | [Company Operational Distress, Restructuring & Layoff Early-Warning Radar](docs/recipes/company-distress-layoff-early-warning.md) | `company_name`, `domain` | $0.79 |
| R68 | [US Home Buyer Closed-Comps Nash Bargaining Offer & Tolerance-Stack Underwriter](docs/recipes/us-home-buyer-nash-offer-underwriter.md) | `location`, `asking_price_usd` | $0.75 |
| R69 | [Supply Chain Multi-Supplier Common-Cause Failure, Ownership & Leontief Graph Audit](docs/recipes/supply-chain-common-cause-failure-graph.md) | `suppliers` | $0.95 |
| R70 | [High-Yield Equity Dividend Trap, Cash-Flow Conservation & Yield-Illusion Audit](docs/recipes/dividend-trap-cashflow-conservation-audit.md) | `ticker` | $0.75 |
| R71 | [Fintech & Financial Institution CFPB Complaint Stability & Enforcement Audit](docs/recipes/fintech-consumer-complaint-stability-audit.md) | `company_name` | $0.55 |
| R72 | [Amazon Submodular PPC Keyword Portfolio & Newsvendor Replenishment Optimizer](docs/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.md) | `asin`, `unit_landed_cost_usd` | $0.55 |
| R73 | [Creator Economy IP Monetization Funnel Conservation & Multi-Platform Moat Audit](docs/recipes/creator-ip-funnel-conservation-audit.md) | `creator_name`, `handle` | $0.50 |
| R74 | [Third-Country Transshipment & US AD/CVD Anti-Circumvention Radar](docs/recipes/transshipment-origin-circumvention-radar.md) | `exporter_name`, `claimed_origin_country` | $0.85 |
| R75 | [Pre-Wire Ocean Container Live Milestone vs Fake/Unloaded B/L Shield](docs/recipes/container-vessel-milestone-vs-paper-bl-fraud.md) | `container_number`, `origin_port` | $0.50 |
| R76 | [SEC XBRL Earnings Accrual Bloat vs Operating Cash-Flow Forensics](docs/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.md) | `ticker_or_cik` | $0.55 |
| R77 | [SEC Late-Filing (NT 10-K/Q), Restatement & Right-Censoring Risk Audit](docs/recipes/right-censored-filing-amendment-pit-audit.md) | `ticker_or_cik` | $0.50 |
| R78 | [Corporate Low-Coupon Debt Maturity Wall & Refinancing Cliff Stress Test](docs/recipes/debt-maturity-refinancing-rate-cliff-audit.md) | `ticker` | $0.50 |
| R79 | [Biotech Clinical-Trial Silent Primary-Endpoint Switching Forensics](docs/recipes/clinical-trial-endpoint-amendment-drift-forensics.md) | `nct_id_or_drug`, `ticker` | $0.85 |
| R80 | [Broken High-Authority Backlink Equity Reclamation & Competitor-404 Hijack](docs/recipes/broken-backlink-404-equity-reclamation-harvester.md) | `target_domain`, `competitor_domain` | $0.25 |
| R81 | [LLM Hallucinated-URL 404 Catcher & Semantic Route-Recovery Engine](docs/recipes/ai-hallucinated-url-404-traffic-catcher.md) | `brand_domain`, `brand_name` | $0.25 |
| R82 | [DTC Affiliate Coupon-Site & Browser-Extension Last-Click Hijack Audit](docs/recipes/affiliate-coupon-parasite-last-click-hijack-audit.md) | `brand_name`, `brand_domain` | $0.35 |
| R83 | [Residential Property Hidden Insurance-Surge, Property-Tax Reset & HOA Cliff Audit](docs/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap.md) | `property_address`, `purchase_price_usd` | $0.45 |
| R84 | [Clinic & MedSpa Roll-Up Key-Practitioner Dependency & Patient-Churn Audit](docs/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.md) | `clinic_name_and_city`, `clinic_domain` | $0.45 |
| R85 | [Commercial Web-Font & Static-Asset Copyright-Troll Exposure Preflight](docs/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.md) | `website_url` | $0.25 |
| R86 | [New Brand/Product Name Trademark, Domain, Package-Registry & GEO Collision Gate](docs/recipes/trademark-domain-social-handle-namespace-collision-preflight.md) | `proposed_brand_name`, `software_or_goods_class` | $0.50 |
| R87 | [Visual Reverse-Search Same-Photo Reseller Collapse & True Mold-Owner Finder](docs/recipes/visual-image-reverse-factory-vs-reseller-cluster.md) | `product_image_url`, `product_keyword_cn` | $0.45 |
| R88 | [Token Bytecode Proxy-Trap, Dynamic Tax & Honeypot Arms-Race Shield](docs/recipes/smart-contract-honeypot-bytecode-arms-race-shield.md) | `chain`, `token_contract_address` | $0.45 |
| R89 | [Treasury Wallet Dormant Unlimited-Approval & Abandoned-Proxy Blast-Radius Audit](docs/recipes/wallet-unlimited-approval-dormant-proxy-exposure.md) | `wallet_address`, `chain` | $0.45 |
| R90 | [Flight Delay/Cancellation Root-Cause Verification & EU261/DOT Entitlement Checker](docs/recipes/flight-cancel-rebooking-eu261-dot-compensation-entitlement.md) | `flight_number`, `flight_date` | $0.45 |

## Call the API

Discovery is free. Check each recipe’s `live_ready` flag at `GET /v1/recipes` before use. Required evidence unavailable returns `HTTP 503` and consumes **0 customer credits (`$0.00`)**. Review `sources` and `limitations` for missing optional evidence.

```sh
curl https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"workload":"coding","max_blended_usd_per_1m":5,"min_tokens_per_sec":60,"monthly_tokens_millions":250}'
```

The remote MCP collection at `/mcp` combines **90 recipes** and **[16 official/reference data APIs](docs/tools/README.md)** (106 tools total). Prefer `/mcp/router` (free `$0.00` search) or one of the 6 vertical packs (`/mcp/recipes/pack/<slug>`) for lean context; or use `/mcp/recipes` for all 90 recipes, `/mcp/pack/data` for the 16 data APIs alone, or `/mcp/recipes/<slug>` for a single recipe. Use a prepaid key for paid MCP calls. REST also supports x402 Base Mainnet USDC where enabled. One credit has a list price of `$0.01`.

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
