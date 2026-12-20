# UnitCostLab Tool Catalog — All 44 Standalone Tool Pages (v1.6.1)

[← Back to Main README](../../README.md) · [Live Interactive Portal](https://api.unitcostlab.com/tools) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json) · [Glama MCP](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api) · [Official MCP Registry (38 Servers)](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api)

Each synchronous tool has a dedicated MCP URL and OpenAPI file. The six monitors also provide free sample reports, product-specific MCP access and downloadable workflows.

- **38 Synchronous REST & MCP APIs** (`160` scenarios, `$0.03–$0.24` per valid result, `$0.00` on errors; **38/38** isolated `/mcp/:slug` endpoints, **38/38** Official MCP Registry servers, **38/38** Apify Public Task landing pages)
- **6 Asynchronous Monitors** (`11` scenarios, `$0.06–$0.12` per preview or first report claim, prepaid Bearer key only)
- **Total:** **44 products · 171 scenarios** · **44 Official MCP Registry Servers** · **5 Apify Store Actors · 50 live Apify Public Tasks (100% sync tool coverage)**

## Trade, Tariffs & Sourcing (10 APIs)

_US tariffs, FBA/parcel cliffs, reverse FOB math, supplier/lab verification & pack unit pricing_

> **Dedicated Apify Store Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp) (10 ready-to-run Public Tasks)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#1** | [China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | Sourcing agents, ERP pricing engines & US importers |
| **#2** | [Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `12 cr` (`$0.12`) | Amazon FBA sellers, 3PL optimizers & packaging engineers |
| **#4** | [China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | Procurement agents, risk officers & B2B sourcing platforms |
| **#5** | [UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | Marketplace gatekeepers, hardware importers & QA auditors |
| **#9** | [Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) | `POST /v1/max-fob-reverse-calc` | `calculate_max_fob_reverse` | `3 cr` (`$0.03`) | Amazon/Shopify sellers, sourcing agents & ERP margin calculators |
| **#16** | [Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) | `POST /v1/unit-price-normalize` | `normalize_unit_prices` | `3 cr` (`$0.03`) | Shopping agents, grocery/CPG price trackers & B2B procurement workflows |
| **#21** | [1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) | `POST /v1/wholesale-1688-moq-margin-room` | `wholesale_1688_moq_margin_room` | `8 cr` (`$0.08`) | Wholesale buyers and marketplace operators |
| **#31** | [Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) | `POST /v1/customs-bol-budget-probe` | `customs_bol_budget_probe` | `4 cr` (`$0.04`) | Import researchers purchasing shipment data |
| **#33** | [Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) | `POST /v1/collectible-bid-grading-suite` | `collectible_bid_grading_suite` | `8 cr` (`$0.08`) | Card dealers, blind-box retailers and used merchandise buyers |
| **#34** | [Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) | `POST /v1/overseas-pain-to-sourcing-brief` | `overseas_pain_to_sourcing_brief` | `6 cr` (`$0.06`) | Sourcing agents, product designers and licensed merchandise teams |

## Compliance, HR & Ad QA (9 APIs)

_US product/CPSC eFiling, EU/US promo rules, state pay transparency, ATS job verification & ad-landing QA_

> **Dedicated Apify Store Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp) (10 ready-to-run Public Tasks)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#3** | [US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | Catalog QA pipelines, compliance teams & listing agents |
| **#6** | [US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) | `POST /v1/us-job-posting-compliance` | `check_us_job_posting_compliance` | `12 cr` (`$0.12`) | ATS workflows, HR ops teams & multi-state job-board syndication agents |
| **#7** | [EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) | `POST /v1/promo-price-compliance` | `check_promo_price_compliance` | `12 cr` (`$0.12`) | DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents |
| **#14** | [Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) | `POST /v1/job-board-verify` | `verify_job_board_listing` | `6 cr` (`$0.06`) | Job aggregators, career agents, recruiting ops & market researchers |
| **#15** | [Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) | `POST /v1/ad-landing-drift` | `check_ad_landing_drift` | `6 cr` (`$0.06`) | Performance marketing agencies, DTC growth teams & ad-monitoring agents |
| **#25** | [LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) | `POST /v1/eu-global-entity-kyb-graph` | `eu_global_entity_kyb_graph` | `8 cr` (`$0.08`) | Supplier onboarding and accounts payable teams |
| **#35** | [Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) | `POST /v1/vehicle-recall-complaint-roi` | `vehicle_recall_complaint_roi` | `6 cr` (`$0.06`) | Fleet safety managers and used car buyers |
| **#36** | [Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) | `POST /v1/food-allergen-recall-qa` | `food_allergen_recall_qa` | `5 cr` (`$0.05`) | Grocery catalog and store QA teams |
| **#38** | [Venue weather alert overlap](./outdoor-event-weather-guard.md) | `POST /v1/outdoor-event-weather-guard` | `outdoor_event_weather_guard` | `4 cr` (`$0.04`) | US event operators and venue coordinators |

## DevSecOps, Mobile & RAG (7 APIs)

_iOS/Android SDK privacy manifests, npm/PyPI OSV & license gating, and web citation freshness audits_

> **Dedicated Apify Store Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp) (10 ready-to-run Public Tasks)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#8** | [iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) | `POST /v1/app-sdk-privacy-diff` | `check_app_sdk_privacy_diff` | `12 cr` (`$0.12`) | iOS/Android/Flutter/React Native CI pipelines & release managers |
| **#11** | [npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | Coding agents, DevSecOps CI gates, engineering leads & legal reviewers |
| **#17** | [RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) | `POST /v1/citation-freshness-check` | `check_citation_freshness` | `5 cr` (`$0.05`) | AI research agents, RAG knowledge-base maintainers, editorial & compliance teams |
| **#23** | [Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) | `POST /v1/academic-citation-integrity` | `academic_citation_integrity` | `5 cr` (`$0.05`) | Review authors, editors and reference managers |
| **#26** | [App release review triage by region and platform](./app-market-review-triage.md) | `POST /v1/app-market-review-triage` | `app_market_review_triage` | `5 cr` (`$0.05`) | Mobile QA and app store teams |
| **#29** | [Major version upgrade and release evidence](./oss-major-upgrade-risk.md) | `POST /v1/oss-major-upgrade-risk` | `oss_major_upgrade_risk` | `4 cr` (`$0.04`) | Release engineers and library maintainers |
| **#32** | [AI crawler and structured data readiness](./ai-site-readiness-audit.md) | `POST /v1/ai-site-readiness-audit` | `ai_site_readiness_audit` | `5 cr` (`$0.05`) | Web publishers and SEO teams |

## Market, Pricing & Content Intel (12 APIs)

_Shopify catalog diffs, SaaS pricing hikes, B2B vendor RDAP checks, store hours, SERP clustering & topic echo_

> **Dedicated Apify Store Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp) (10 ready-to-run Public Tasks)

| # | Standalone Doc Page | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#10** | [B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | B2B buyers, marketplace trust & safety teams, procurement & compliance agents |
| **#12** | [Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | DTC brands, pricing agents, merchandising analysts & automated store trackers |
| **#13** | [SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) | `POST /v1/saas-pricing-diff` | `diff_saas_pricing` | `5 cr` (`$0.05`) | FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents |
| **#18** | [Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) | `POST /v1/local-hours-holiday-check` | `check_local_hours_holiday` | `3 cr` (`$0.03`) | Local directory QA teams, field logistics dispatchers & travel/concierge agents |
| **#19** | [SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) | `POST /v1/serp-intent-overlap` | `analyze_serp_intent_overlap` | `4 cr` (`$0.04`) | SEO platforms, programmatic content pipelines & growth marketing agents |
| **#20** | [Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) | `POST /v1/cross-platform-topic-echo` | `analyze_cross_platform_topics` | `4 cr` (`$0.04`) | Creator workflows, product research teams, social listening & editorial agents |
| **#22** | [Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) | `POST /v1/return-vs-rewrite-triage` | `return_vs_rewrite_triage` | `6 cr` (`$0.06`) | After-sales managers and quality teams |
| **#24** | [Branch Review Drop & Menu Price Check](./local-review-inflection.md) | `POST /v1/local-review-inflection` | `local_review_inflection` | `4 cr` (`$0.04`) | Franchise operators and review managers |
| **#27** | [Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) | `POST /v1/tutorial-faq-gap-falsifier` | `tutorial_faq_gap_falsifier` | `5 cr` (`$0.05`) | Support editors and product teams |
| **#28** | [Brand vs channel checkout price and availability](./brand-channel-price-gap.md) | `POST /v1/brand-channel-price-gap` | `brand_channel_price_gap` | `5 cr` (`$0.05`) | Brand managers and fulfillment operators |
| **#30** | [Incremental place enrichment and duplicate review](./place-dedupe-increment.md) | `POST /v1/place-dedupe-increment` | `place_dedupe_increment` | `4 cr` (`$0.04`) | Map data teams and lead researchers |
| **#37** | [Music recording identity and artist page audit](./music-catalog-split-audit.md) | `POST /v1/music-catalog-split-audit` | `music_catalog_split_audit` | `5 cr` (`$0.05`) | Record labels and digital distributors |

## Asynchronous Scheduled Monitors (6 Products · 11 Scenarios)

[Free samples](https://api.unitcostlab.com/monitors) · [MCP and workflows](../../ops/monitor-distribution/README.md) · [OpenAPI](https://api.unitcostlab.com/openapi/monitors.json)

> The [catalog](https://api.unitcostlab.com/v1/monitors) is free. Use a prepaid key to run an analysis or manage a job. Only a successful analysis and the first claim of each report version incur charges.

| # | Standalone Doc Page | Product Slug | Scenarios | Price | Target Audience |
| :-: | :--- | :--- | :---: | :---: | :--- |
| **M1** | [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) | `geo-vs-seo-visibility-monitor` | 2 | `12 cr` (`$0.12`) | SEO agencies, editors and brand growth teams |
| **M2** | [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) | `funded-hiring-velocity-monitor` | 2 | `8 cr` (`$0.08`) | Sales intelligence and government contracting teams |
| **M3** | [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) | `sec-rumor-earnings-clock` | 3 | `6 cr` (`$0.06`) | Financial news desks, corporate researchers and investor relations teams |
| **M4** | [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) | `competitor-ad-angle-tracker` | 2 | `8 cr` (`$0.08`) | Creative strategists and brand search teams |
| **M5** | [SaaS switch triggers](./saas-churn-trigger-digest.md) | `saas-churn-trigger-digest` | 1 | `8 cr` (`$0.08`) | SaaS product and competitive research teams |
| **M6** | [Public disclosure timeline](./patent-prior-art-timeline.md) | `patent-prior-art-timeline` | 1 | `12 cr` (`$0.12`) | R&D and patent search teams |
