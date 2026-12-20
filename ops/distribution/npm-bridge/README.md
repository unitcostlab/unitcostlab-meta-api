# @unitcostlab/mcp

Use **50 live-data recipes** with the UnitCostLab stdio bridge. The full catalog also includes 16 supporting data APIs.

## Quick Start (Single Tool or Full Studio)

```bash
# Connect to the live-data recipe bundle
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp --tool recipes

# Connect to a dedicated single-tool MCP server
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp --tool amazon-asin-profit-compliance

# Or connect to all 66 tools
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp
```

## Available Slugs (66)

- `amazon-asin-profit-compliance` — Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit (`$0.20`)
- `company-live-due-diligence` — Company & Supplier Live Multi-Source Due Diligence Dossier (`$0.25`)
- `competitor-ad-and-landing-intel` — Competitor Live Ad Library & Landing-Page Offer Drift Audit (`$0.20`)
- `geo-ai-search-visibility` — Live Google SERP, AI Overview & ChatGPT GEO Visibility (`$0.25`)
- `collectible-live-market-bid` — Collectible Live eBay Accepted-Offer Comps & Max Safe Bid (`$0.15`)
- `app-release-review-triage` — Mobile App Release, Crash & Review Triage (`$0.15`)
- `saas-renewal-churn-intel` — SaaS Renewal Leverage and Churn Risk Signals (`$0.25`)
- `sec-insider-filings-audit` — SEC Insider Trading, Filings & Sentiment Audit (`$0.25`)
- `retail-channel-arbitrage` — US Retail Channel Arbitrage & Sourcing Benchmark (`$0.20`)
- `local-storefront-reputation` — Local Storefront Reputation, Hours & Review Inflection (`$0.15`)
- `patent-prior-art-landscape` — Patent Prior Art, Claims & Academic Overlap (`$0.20`)
- `hiring-funding-velocity` — Hiring Velocity and SEC Form D Funding Signals (`$0.20`)
- `us-str-vs-ltr-property-underwrite` — US Property STR vs LTR Cash-Flow Underwriting (`$0.75`)
- `us-equity-altdata-divergence` — US Equity Wall Street vs Alt-Data Divergence Radar (`$0.99`)
- `prediction-market-alpha-audit` — Prediction Market Cross-Venue Arbitrage & Rule Risk Audit (`$0.50`)
- `cn-to-global-product-arbitrage` — China Viral Trend to Global Retail Arbitrage Radar (`$0.50`)
- `creator-sponsorship-roi-audit` — Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit (`$0.40`)
- `b2b-account-attack-brief` — B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2) (`$0.60`)
- `domain-acquisition-risk-audit` — Domain Acquisition, SEO Penalty & PBN Risk Audit (`$0.50`)
- `used-car-true-value-recall-audit` — Used Car True Value, Dealer Markup & NHTSA Recall Audit (`$0.40`)
- `cre-retail-site-selection-score` — Commercial Retail Site Selection & Demographic Underwriting (`$0.85`)
- `employer-offer-truth-audit` — Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit (`$0.45`)
- `llm-model-cost-quality-router` — Live LLM Cost-Quality-Latency Pareto Router (`$0.40`)
- `hedge-fund-activist-13d-radar` — Activist 13D/13F, Congressional Trades & Insider Convergence Radar (`$0.75`)
- `defi-protocol-real-yield-audit` — DeFi Protocol Real Yield vs Token Emission & Mindshare Audit (`$0.45`)
- `agency-vendor-credibility-audit` — B2B Agency & Outsourcing Vendor Credibility Audit (`$0.50`)
- `multi-model-brand-share-of-voice` — Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI) (`$0.60`)
- `startup-breakout-vc-diligence` — Early-Stage Startup Breakout & VC Diligence Pack (`$0.75`)
- `ipo-s1-market-readiness-brief` — Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality (`$0.85`)
- `us-neighborhood-relocation-cost-index` — US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit (`$0.50`)
- `douyin-live-trend-to-tiktok-shop` — Douyin Live Breakout to TikTok Shop Arbitrage Scanner (`$0.55`)
- `youtube-sponsored-ad-saturation` — YouTube Category Sponsor Ad Saturation & Audience Conversion Audit (`$0.45`)
- `brand-counterfeit-channel-leak` — Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit (`$0.50`)
- `tiktok-viral-sound-product-velocity` — TikTok Viral Hashtag & Product Inflection Velocity Tracker (`$0.40`)
- `xiaohongshu-seeding-roi-audit` — Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit (`$0.45`)
- `shopify-dtc-brand-xray` — Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust) (`$0.60`)
- `saas-category-switching-matrix` — SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit) (`$0.55`)
- `china-factory-export-truth-deep` — Deep China Factory Customs, 1688 & Sanctions Penetration Pack (`$0.85`)
- `travel-hotel-pricing-parity-audit` — Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit (`$0.35`)
- `seo-content-moat-keyword-gap` — AI-Resistant High-Value SEO Keyword Gap Blueprint (`$0.55`)
- `b2b-decision-maker-verify-pack` — B2B Org Mail-Pattern, Activity & Funding Reachability Pack (`$0.65`)
- `us-statute-industry-compliance-brief` — US Federal/State Statute & Live Recall Compliance Brief (`$0.55`)
- `us-address-business-fraud-shield` — US Merchant Physical Address & Shell-Company Fraud Shield (`$0.40`)
- `web3-talent-compensation-radar` — Web3 & AI Engineering Compensation & Hiring Health Radar (`$0.45`)
- `vc-fund-dry-powder-thesis-radar` — VC Fund Dry Powder, Recent Deals & Thesis Fit Radar (`$0.75`)
- `auto-fleet-lease-vs-buy-tco` — US Auto Lease vs Buy 36-Month Total Cost Underwriter (`$0.40`)
- `crypto-narrative-mindshare-vs-tvl` — Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector (`$0.50`)
- `enterprise-cyber-supplychain-exposure` — Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit (`$0.55`)
- `podcast-newsletter-sponsor-fit` — Podcast, Long-Form Video & Newsletter Sponsor Fit Audit (`$0.40`)
- `global-commodity-freight-weather-risk` — Global Freight Hub Weather, Fuel & Tariff Disruption Radar (`$0.50`)
- `cn-us-landed-cost` — China to US Landed Cost, Tariff, Freight & Margin Calculator (`$0.12`)
- `us-compliance-guard` — US Product Compliance, CPSC eFiling & Listing Copy Linter (`$0.12`)
- `china-supplier-audit` — China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener (`$0.24`)
- `cert-lab-verify` — UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier (`$0.24`)
- `entity-domain-consistency` — B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check (`$0.08`)
- `oss-package-health-audit` — npm & PyPI Package Security (OSV), License & Health Gate (`$0.04`)
- `shopify-catalog-diff` — Shopify Store Catalog Price, Promo & Stockout Diff API (`$0.05`)
- `saas-pricing-diff` — SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector (`$0.05`)
- `job-board-verify` — Job Listing Official ATS & Remote Geo-Limit Verifier (`$0.06`)
- `citation-freshness-check` — RAG & Web Citation Link-Rot, Quote & Number Drift Verifier (`$0.05`)
- `local-hours-holiday-check` — Local Business Hours vs. Map Conflict & Holiday Risk Checker (`$0.03`)
- `academic-citation-integrity` — Academic DOI Retraction & Study Lineage Audit (`$0.05`)
- `eu-global-entity-kyb-graph` — LEI, EU VAT & Corporate Lineage Screening (`$0.08`)
- `app-market-review-triage` — App release review triage by region and platform (`$0.05`)
- `ai-site-readiness-audit` — AI crawler and structured data readiness (`$0.05`)
- `outdoor-event-weather-guard` — Venue weather alert overlap (`$0.04`)
