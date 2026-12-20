# UnitCostLab Meta-API Studio

UnitCostLab is the umbrella brand for all our Meta-APIs across industries. Each API serves a specific audience and use case.

## Production Gateway · v1.6.0 (38 Synchronous APIs + 6 Async Monitors)

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![Tool Docs](https://img.shields.io/badge/Tool%20Docs-44%20Standalone%20Pages-0969da?style=flat-square)](docs/tools/README.md)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-44%20Active%20Servers%20(v1.6.1)-6f42c1?style=flat-square)](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![Apify Store](https://img.shields.io/badge/Apify%20Store-5%20Actors%20%C2%B7%2050%20Tasks%20(38%2F38)-00c853?style=flat-square)](https://apify.com/unitcostlab)
[![Glama MCP](https://img.shields.io/badge/Glama%20MCP-100%25%20Profile-8957e5?style=flat-square)](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api)

> **Browse all 44 standalone tool documentation pages:** [**`docs/tools/README.md`**](docs/tools/README.md) — every synchronous API (`#1–#38`) and asynchronous monitor (`M1–M6`) has its own GitHub page with full OpenAPI / JSON Schema parameters, dedicated single-tool `/mcp/:slug` and `/openapi/:slug.json` endpoints, Official MCP Registry listings, scenarios, copy-paste REST `curl`, x402 Base USDC pricing, and live Apify Public Task links (**38/38** sync tools covered).

The `v1.6.0` production gateway exposes **38 synchronous REST & Streamable HTTP MCP APIs** (`160` automation presets; `3–24 credits = $0.03–$0.24`) and **6 asynchronous monitors** (`11` presets; `6–12 credits = $0.06–$0.12` via prepaid key at `GET /v1/monitors`) — **44 products and 171 scenarios** in total.

All endpoints share one fine-grained prepaid credit ledger (`cent_v2`: `1 credit = $0.01`) and a strict `HTTP 400/401/402/413/429/503 = $0.00` zero-charge contract across Stripe Prepaid REST, Streamable HTTP MCP (`/mcp`), x402 Base Mainnet USDC (`eip155:8453`), Apify Standby & Standard Dataset Run Pay-Per-Event, and Monid Connector.

Designed for AI agents, compliance automation, CI/CD release gates, pricing engines, and sourcing copilots: **compact JSON payloads, deterministic local rules + real-time zero-cost official APIs (`api.fda.gov`, OSV.dev, RDAP, npm/PyPI, CPSC, Greenhouse/Lever/Ashby, ECB FX, GOV.UK, Crossref/OpenAlex/Europe PMC, GLEIF/VIES, NWS/NHTSA), temporal `as_of_date` rulebook gating, SSRF-hardened outbound HTTP, and strict zero-charge protection on errors.**

---

### Live Synchronous Endpoints (`#1–#38`)

| # | Standalone GitHub Doc | REST Endpoint | MCP Tool Name | Price (`$0.01/cr`) | Live Page & Summary |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#1** | [CN→US Landed Cost](docs/tools/cn-us-landed-cost.md) | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/cn-us-landed-cost) · CN/HK→US HTSUS MFN + Sec. 301/232 + CBP MPF/HMF, freight quotes, margin & AD/CVD/CPSC screening. |
| **#2** | [Packaging Fee-Cliff](docs/tools/packaging-fee-cliff.md) | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/packaging-fee-cliff) · Amazon FBA 2026 size-tier & UPS/FedEx Ground AHS/LPS fee-cliff optimizer with tooling payback. |
| **#3** | [US Compliance Guard](docs/tools/us-compliance-guard.md) | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/us-compliance-guard) · 2026-07 CPSC eFiling/PGA readiness, CPC/GCC, SaferProducts recall match & US listing linter. |
| **#4** | [China Supplier Audit](docs/tools/china-supplier-audit.md) | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | [Live](https://api.unitcostlab.com/tools/china-supplier-audit) · China/HK supplier USCC check, DHS UFLPA/OFAC SDN/BIS/CMIC screening & R13 proxy-export checks. |
| **#5** | [Cert & Lab Verifier](docs/tools/cert-lab-verify.md) | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | [Live](https://api.unitcostlab.com/tools/cert-lab-verify) · UL scope, FCC Covered List/restricted labs, live openFDA 510(k)/UDI/recalls & CPSC lab scopes. |
| **#6** | [US Job Posting Gate](docs/tools/us-job-posting-compliance.md) | `POST /v1/us-job-posting-compliance` | `check_us_job_posting_compliance` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/us-job-posting-compliance) · US 18-jurisdiction pay transparency & ATS-to-job-board salary drift release gate. |
| **#7** | [Promo Price Auditor](docs/tools/promo-price-compliance.md) | `POST /v1/promo-price-compliance` | `check_promo_price_compliance` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/promo-price-compliance) · EU Omnibus Art. 6a (`C-330/23` 30-day low), UK DMCC & US FTC / CA § 17501 promo audit. |
| **#8** | [App SDK Privacy Diff](docs/tools/app-sdk-privacy-diff.md) | `POST /v1/app-sdk-privacy-diff` | `check_app_sdk_privacy_diff` | `12 cr` (`$0.12`) | [Live](https://api.unitcostlab.com/tools/app-sdk-privacy-diff) · iOS/Android/Flutter/RN lockfile diff for Apple `PrivacyInfo.xcprivacy`, ATT & Play Data Safety. |
| **#9** | [Max FOB Reverse Calc](docs/tools/max-fob-reverse-calc.md) | `POST /v1/max-fob-reverse-calc` | `calculate_max_fob_reverse` | `3 cr` (`$0.03`) | [Live](https://api.unitcostlab.com/tools/max-fob-reverse-calc) · Reverse-solve max whole-cent FOB bid from target US margin & rank MOQ supplier quotes. |
| **#10** | [Entity & Domain Check](docs/tools/entity-domain-consistency.md) | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | [Live](https://api.unitcostlab.com/tools/entity-domain-consistency) · B2B wire beneficiary, webmail spoofing, RDAP domain age, MX/SPF/DMARC & sanctions check. |
| **#11** | [OSS Package Health](docs/tools/oss-package-health-audit.md) | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/oss-package-health-audit) · npm/PyPI OSV CVEs, slopsquatting, SPDX copyleft policy & OpenSSF Scorecard via deps.dev. |
| **#12** | [Shopify Catalog Diff](docs/tools/shopify-catalog-diff.md) | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/shopify-catalog-diff) · Stateless Shopify catalog snapshot or public `/products.json` diff for price, promo & stock changes. |
| **#13** | [SaaS Pricing Diff](docs/tools/saas-pricing-diff.md) | `POST /v1/saas-pricing-diff` | `diff_saas_pricing` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/saas-pricing-diff) · SaaS renewal cost delta, per-seat shift & quota shrinkflation detector. |
| **#14** | [Job Board Verifier](docs/tools/job-board-verify.md) | `POST /v1/job-board-verify` | `verify_job_board_listing` | `6 cr` (`$0.06`) | [Live](https://api.unitcostlab.com/tools/job-board-verify) · Cross-check job listings against official Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits. |
| **#15** | [Ad-Landing Drift](docs/tools/ad-landing-drift.md) | `POST /v1/ad-landing-drift` | `check_ad_landing_drift` | `6 cr` (`$0.06`) | [Live](https://api.unitcostlab.com/tools/ad-landing-drift) · Paid ad copy vs. landing page price, promo code & stock drift auditor. |
| **#16** | [Unit-Price Normalizer](docs/tools/unit-price-normalize.md) | `POST /v1/unit-price-normalize` | `normalize_unit_prices` | `3 cr` (`$0.03`) | [Live](https://api.unitcostlab.com/tools/unit-price-normalize) · Multi-pack, weight, volume, shipping, tax & FX landed unit-price comparator. |
| **#17** | [Citation Freshness](docs/tools/citation-freshness-check.md) | `POST /v1/citation-freshness-check` | `check_citation_freshness` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/citation-freshness-check) · RAG & web citation link-rot, paywall, redirect, quote & figure drift verifier. |
| **#18** | [Local Hours & Holiday](docs/tools/local-hours-holiday-check.md) | `POST /v1/local-hours-holiday-check` | `check_local_hours_holiday` | `3 cr` (`$0.03`) | [Live](https://api.unitcostlab.com/tools/local-hours-holiday-check) · Official site/JSON-LD store hours vs. map listings & regional holiday closure checker. |
| **#19** | [SERP Intent Overlap](docs/tools/serp-intent-overlap.md) | `POST /v1/serp-intent-overlap` | `analyze_serp_intent_overlap` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/serp-intent-overlap) · SERP URL/host intent overlap & merge-vs-split SEO keyword clustering. |
| **#20** | [Cross-Platform Echo](docs/tools/cross-platform-topic-echo.md) | `POST /v1/cross-platform-topic-echo` | `analyze_cross_platform_topics` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/cross-platform-topic-echo) · Cross-platform topic deduplication & independent signal echo check. |
| **#21** | [1688 MOQ Margin Room](docs/tools/wholesale-1688-moq-margin-room.md) | `POST /v1/wholesale-1688-moq-margin-room` | `wholesale_1688_moq_margin_room` | `8 cr` (`$0.08`) | [Live](https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room) · 1688 MOQ tiers, purchase ceiling & break-even sell-through calculator. |
| **#22** | [Return vs. Rewrite](docs/tools/return-vs-rewrite-triage.md) | `POST /v1/return-vs-rewrite-triage` | `return_vs_rewrite_triage` | `6 cr` (`$0.06`) | [Live](https://api.unitcostlab.com/tools/return-vs-rewrite-triage) · Return ticket, listing copy rewrite & batch inspection triage. |
| **#23** | [Academic DOI Audit](docs/tools/academic-citation-integrity.md) | `POST /v1/academic-citation-integrity` | `academic_citation_integrity` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/academic-citation-integrity) · Academic DOI retraction, correction & study lineage audit. |
| **#24** | [Branch Review Drop](docs/tools/local-review-inflection.md) | `POST /v1/local-review-inflection` | `local_review_inflection` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/local-review-inflection) · Multi-branch review drop inflection & like-for-like menu price check. |
| **#25** | [EU/Global KYB Graph](docs/tools/eu-global-entity-kyb-graph.md) | `POST /v1/eu-global-entity-kyb-graph` | `eu_global_entity_kyb_graph` | `8 cr` (`$0.08`) | [Live](https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph) · GLEIF LEI, EU VIES VAT & corporate parent lineage sanctions screening. |
| **#26** | [App Review Triage](docs/tools/app-market-review-triage.md) | `POST /v1/app-market-review-triage` | `app_market_review_triage` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/app-market-review-triage) · App release review triage by region, version & platform. |
| **#27** | [Tutorial & FAQ Gap](docs/tools/tutorial-faq-gap-falsifier.md) | `POST /v1/tutorial-faq-gap-falsifier` | `tutorial_faq_gap_falsifier` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier) · Challenge tutorial, FAQ & spare part documentation gaps with alias verification. |
| **#28** | [Brand vs. Channel Gap](docs/tools/brand-channel-price-gap.md) | `POST /v1/brand-channel-price-gap` | `brand_channel_price_gap` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/brand-channel-price-gap) · Brand vs. retail channel checkout price & availability gap comparison. |
| **#29** | [OSS Major Upgrade](docs/tools/oss-major-upgrade-risk.md) | `POST /v1/oss-major-upgrade-risk` | `oss_major_upgrade_risk` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/oss-major-upgrade-risk) · Major version upgrade breaking-change & reproduced blocker evidence audit. |
| **#30** | [Place Dedupe & Enrich](docs/tools/place-dedupe-increment.md) | `POST /v1/place-dedupe-increment` | `place_dedupe_increment` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/place-dedupe-increment) · Incremental place enrichment, exact identity matching & duplicate review. |
| **#31** | [Customs BOL Probe](docs/tools/customs-bol-budget-probe.md) | `POST /v1/customs-bol-budget-probe` | `customs_bol_budget_probe` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/customs-bol-budget-probe) · Bill of lading search scope, HTS candidate & paid data cost preview. |
| **#32** | [AI Site Readiness](docs/tools/ai-site-readiness-audit.md) | `POST /v1/ai-site-readiness-audit` | `ai_site_readiness_audit` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/ai-site-readiness-audit) · AI crawler access, robots.txt, sitemap redirect & JSON-LD structured data audit. |
| **#33** | [Collectible & Grading](docs/tools/collectible-bid-grading-suite.md) | `POST /v1/collectible-bid-grading-suite` | `collectible_bid_grading_suite` | `8 cr` (`$0.08`) | [Live](https://api.unitcostlab.com/tools/collectible-bid-grading-suite) · Collectible net bids, PSA grading hurdles, blind-box recovery & refurb economics. |
| **#34** | [Pain to Sample Brief](docs/tools/overseas-pain-to-sourcing-brief.md) | `POST /v1/overseas-pain-to-sourcing-brief` | `overseas_pain_to_sourcing_brief` | `6 cr` (`$0.06`) | [Live](https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief) · Overseas buyer feedback deduplication, rights check & factory sample brief. |
| **#35** | [Vehicle Recall & ROI](docs/tools/vehicle-recall-complaint-roi.md) | `POST /v1/vehicle-recall-complaint-roi` | `vehicle_recall_complaint_roi` | `6 cr` (`$0.06`) | [Live](https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi) · Vehicle safety recall campaigns, pre-recall complaint gap & EV payback ROI. |
| **#36** | [Food Allergen QA](docs/tools/food-allergen-recall-qa.md) | `POST /v1/food-allergen-recall-qa` | `food_allergen_recall_qa` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/food-allergen-recall-qa) · Food listing allergen copy claims & recall lot QA. |
| **#37** | [Music Split Audit](docs/tools/music-catalog-split-audit.md) | `POST /v1/music-catalog-split-audit` | `music_catalog_split_audit` | `5 cr` (`$0.05`) | [Live](https://api.unitcostlab.com/tools/music-catalog-split-audit) · Music recording ISRC identity, duplicate redelivery & artist page split audit. |
| **#38** | [Venue Weather Guard](docs/tools/outdoor-event-weather-guard.md) | `POST /v1/outdoor-event-weather-guard` | `outdoor_event_weather_guard` | `4 cr` (`$0.04`) | [Live](https://api.unitcostlab.com/tools/outdoor-event-weather-guard) · US venue weather alert polygon, zone code & timezone overlap guard. |

### Monitors (`6 Products · 11 Scenarios`)

[**Explore 6 monitors and 11 free reports**](https://api.unitcostlab.com/monitors) · [**Download 33 workflows**](ops/monitor-distribution/README.md) · [OpenAPI](https://api.unitcostlab.com/openapi/monitors.json)

Use `https://api.unitcostlab.com/mcp/monitors` for six analyses and seven job tools. A product-specific MCP URL exposes its own analysis and seven job tools. Connecting and listing tools are free. Use only authorized, de-identified observations. Creating or updating a job is free. A successful `POST /v1/monitors/preview` or the first claim of a report version costs 6, 8 or 12 credits. Claiming the same version again costs zero. The hosted service analyzes supplied snapshots. Your workflow controls data collection.

Free catalog at [`GET /v1/monitors`](https://api.unitcostlab.com/v1/monitors). The following routes require prepaid credentials. `POST /v1/monitors/preview`, `POST /v1/monitors/jobs`, `POST /v1/monitors/jobs/:jobId/samples`, and `POST /v1/monitors/jobs/:jobId/reports/:version/claim` on the hosted gateway (prepaid `Bearer ama_live_...` key only; `6–12 credits` per preview or first claim of each report version; repeat claims cost `$0.00`):

- [**`geo-vs-seo-visibility-monitor`**](docs/tools/geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`) — AI citations vs. organic search visibility (`2` scenarios)
- [**`funded-hiring-velocity-monitor`**](docs/tools/funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`) — Post-funding & federal award hiring monitor (`2` scenarios)
- [**`sec-rumor-earnings-clock`**](docs/tools/sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`) — SEC disclosure & earnings clock (`3` scenarios)
- [**`competitor-ad-angle-tracker`**](docs/tools/competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`) — Competitor ad angles & brand search (`2` scenarios)
- [**`saas-churn-trigger-digest`**](docs/tools/saas-churn-trigger-digest.md) (`8 cr` / `$0.08`) — SaaS switch & churn trigger digest (`1` scenario)
- [**`patent-prior-art-timeline`**](docs/tools/patent-prior-art-timeline.md) (`12 cr` / `$0.12`) — Patent public disclosure timeline (`1` scenario)

### Distribution Channels & Multi-Platform Matrix (`44` MCP Servers · `50` Apify Tasks)

- **Official MCP Registry (`44` Active Live Servers: `38` sync tools at `v1.6.1` + `6` monitors at `v1.6.0`):** [Browse all 44 `com.unitcostlab.api/*` servers](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api) — all `38` synchronous tools (`#1–#38`) are registered as dedicated single-tool MCP servers (`https://api.unitcostlab.com/mcp/<slug>`) with matching single-tool OpenAPI 3.1 specs (`https://api.unitcostlab.com/openapi/<slug>.json`); `https://api.unitcostlab.com/mcp` exposes the full 38-tool studio gateway with calibrated `initialize.instructions`.
  - [Six monitor entries](ops/monitor-distribution/mcp-registry/) each expose a product analysis and seven job tools at `https://api.unitcostlab.com/mcp/monitors/<slug>`.
- **Apify Store (Pay-Per-Event, 5 Actors · 50 Ready-to-Run Public Tasks covering `38/38` sync tools):**
  - [Full Studio — All 38 MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api) (`10` Public Tasks)
  - [Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp) (`10` Public Tasks)
  - [Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp) (`10` Public Tasks)
  - [DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp) (`10` Public Tasks)
  - [Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp) (`10` Public Tasks)
- **Glama MCP Directory:** [All `com.unitcostlab.api` Connectors](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api) (primary 38-tool studio connector verified at `100%` profile score; new Official MCP Registry endpoints import automatically on Glama's hourly sync)
- **Standalone Agent Packs & Discoverability Standard in This Repo:** [`docs/tools/`](docs/tools/README.md) (`44` full API & monitor guides) · [`mcp-servers/`](mcp-servers/) (`38` isolated single-tool MCP server configs) · [`skills/`](skills/) (`38` installable Agent `SKILL.md` packs) · [`docs/TOOL_DISCOVERABILITY_SPEC.md`](docs/TOOL_DISCOVERABILITY_SPEC.md) (mandatory discoverability, parameter schema & 152-case selection eval standard) · [`evals/`](evals/) (`152`-case tool selection benchmark & CI gate)
- **Interactive Studio Portal & Machine Discovery:**
  - Portal: [`https://api.unitcostlab.com`](https://api.unitcostlab.com) · [`/tools`](https://api.unitcostlab.com/tools) · [`/docs`](https://api.unitcostlab.com/docs) · [`/pricing`](https://api.unitcostlab.com/pricing)
  - Machine Discovery: [`/openapi.json`](https://api.unitcostlab.com/openapi.json) · `/openapi/:slug.json` (`38` single-tool specs) · `/mcp/:slug` (`38` isolated MCP servers) · [`/monid-connector.json`](https://api.unitcostlab.com/monid-connector.json) · [`/.well-known/webmcp.json`](https://api.unitcostlab.com/.well-known/webmcp.json) · [`/llms.txt`](https://api.unitcostlab.com/llms.txt) · [`/sitemap.xml`](https://api.unitcostlab.com/sitemap.xml) · [`/healthz`](https://api.unitcostlab.com/healthz) · [`/v1/monitors`](https://api.unitcostlab.com/v1/monitors) · [`/v1/account/balance`](https://api.unitcostlab.com/v1/account/balance)

---

## Quick Usage

### 1. REST API Example (`curl`)

```bash
curl -X POST https://api.unitcostlab.com/v1/cn-us-landed-cost \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "unit_fob_usd": 2.4,
    "quantity": 500,
    "shipping_mode": "express_air",
    "unit_weight_kg": 0.08,
    "carton_cm": { "length": 50, "width": 40, "height": 30 },
    "units_per_carton": 100
  }'
```

### 2. Remote MCP Server (Claude Desktop / Cursor / Windsurf / Agents)

```json
{
  "mcpServers": {
    "unitcostlab": {
      "url": "https://api.unitcostlab.com/mcp",
      "headers": {
        "Authorization": "Bearer ama_live_YOUR_KEY"
      }
    }
  }
}
```

`initialize`, `tools/list` (38 tools), and `GET /v1/account/balance` are always `$0.00`.

### 3. Local Development & Regenerating Docs

```bash
npm install
npm run sync:hts                             # Sync official USITC HTSUS SQLite schedule
node --import tsx scripts/generate-tool-docs.ts  # Regenerate docs/tools/*.md from source
npm run typecheck                            # TypeScript strict check
npm run build                                # Compile to dist/
npm test                                     # Full regression suite
npm start                                    # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimates and public-domain rule/sanctions/openFDA/OSV/RDAP/academic/recall/weather screening. Never fabricates lookups for WAF-restricted portals and does not constitute a binding CBP ruling or legal opinion.

Built by **[UnitCostLab](https://unitcostlab.com)**.
