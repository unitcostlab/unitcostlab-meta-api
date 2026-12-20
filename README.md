# UnitCostLab Meta-API Studio

UnitCostLab is the umbrella brand for all our Meta-APIs across industries. Each API serves a specific audience and use case.

## Production Gateway · v1.6.0 (38 Synchronous APIs + 6 Async Monitors)

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP v1.6.0](https://img.shields.io/badge/MCP%20v1.6.0-38%20tools-6f42c1?style=flat-square)](https://api.unitcostlab.com/mcp)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![USITC](https://img.shields.io/badge/USITC-2026HTSRev24-0366d6?style=flat-square)](https://api.unitcostlab.com/healthz)
[![Sanctions](https://img.shields.io/badge/DHS%20UFLPA%20%2B%20OFAC-10%2C323%20snapshot%20records-d73a49?style=flat-square)](https://api.unitcostlab.com/healthz)

The `v1.6.0` production gateway exposes **38 synchronous REST & Streamable HTTP MCP APIs** (`160` automation presets; `3–24 credits = $0.03–$0.24`) and **6 asynchronous scheduled monitor products** (`11` presets; `6–12 credits` via prepaid key at `GET /v1/monitors`) — **44 products and 171 scenarios** in total.

All endpoints share one fine-grained prepaid credit ledger (`cent_v2`: `1 credit = $0.01`) and a strict `HTTP 400/401/402/413/429/503 = $0.00` zero-charge contract across Stripe Prepaid REST, Streamable HTTP MCP (`/mcp`), x402 Base Mainnet USDC (`eip155:8453`), Apify Standby & Standard Dataset Run Pay-Per-Event, and Monid Connector.

Designed for AI agents, compliance automation, CI/CD release gates, pricing engines, and sourcing copilots: **compact JSON payloads, deterministic local rules + real-time zero-cost official APIs (`api.fda.gov`, OSV.dev, RDAP, npm/PyPI, CPSC, Greenhouse/Lever/Ashby, ECB FX, GOV.UK, Crossref/OpenAlex/Europe PMC, GLEIF/VIES, NWS/NHTSA), temporal `as_of_date` rulebook gating, SSRF-hardened outbound HTTP, and strict zero-charge protection on errors.**

---

### Live Synchronous Endpoints (`#1–#38`)

| # | REST Endpoint | MCP Tool Name | Price (`$0.01/cr`) | Landing Page & Summary |
| :-: | :--- | :--- | :---: | :--- |
| **#1** | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | [`/tools/cn-us-landed-cost`](https://api.unitcostlab.com/tools/cn-us-landed-cost) · CN/HK→US HTSUS MFN + Sec. 301/232 + CBP MPF/HMF, freight quotes, margin & AD/CVD/CPSC screening. |
| **#2** | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `12 cr` (`$0.12`) | [`/tools/packaging-fee-cliff`](https://api.unitcostlab.com/tools/packaging-fee-cliff) · Amazon FBA 2026 size-tier & UPS/FedEx Ground AHS/LPS fee-cliff optimizer with tooling payback. |
| **#3** | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | [`/tools/us-compliance-guard`](https://api.unitcostlab.com/tools/us-compliance-guard) · 2026-07 CPSC eFiling/PGA readiness, CPC/GCC, SaferProducts recall match & US listing linter. |
| **#4** | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | [`/tools/china-supplier-audit`](https://api.unitcostlab.com/tools/china-supplier-audit) · China/HK supplier USCC check, DHS UFLPA/OFAC SDN/BIS/CMIC screening & R13 proxy-export checks. |
| **#5** | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | [`/tools/cert-lab-verify`](https://api.unitcostlab.com/tools/cert-lab-verify) · UL scope, FCC Covered List/restricted labs, live openFDA 510(k)/UDI/recalls & CPSC lab scopes. |
| **#6** | `POST /v1/us-job-posting-compliance` | `check_us_job_posting_compliance` | `12 cr` (`$0.12`) | [`/tools/us-job-posting-compliance`](https://api.unitcostlab.com/tools/us-job-posting-compliance) · US 18-jurisdiction pay transparency & ATS-to-job-board salary drift release gate. |
| **#7** | `POST /v1/promo-price-compliance` | `check_promo_price_compliance` | `12 cr` (`$0.12`) | [`/tools/promo-price-compliance`](https://api.unitcostlab.com/tools/promo-price-compliance) · EU Omnibus Art. 6a (`C-330/23` 30-day low), UK DMCC & US FTC / CA § 17501 promo audit. |
| **#8** | `POST /v1/app-sdk-privacy-diff` | `check_app_sdk_privacy_diff` | `12 cr` (`$0.12`) | [`/tools/app-sdk-privacy-diff`](https://api.unitcostlab.com/tools/app-sdk-privacy-diff) · iOS/Android/Flutter/RN lockfile diff for Apple `PrivacyInfo.xcprivacy`, ATT & Play Data Safety. |
| **#9** | `POST /v1/max-fob-reverse-calc` | `calculate_max_fob_reverse` | `3 cr` (`$0.03`) | [`/tools/max-fob-reverse-calc`](https://api.unitcostlab.com/tools/max-fob-reverse-calc) · Reverse-solve max whole-cent FOB bid from target US margin & rank MOQ supplier quotes. |
| **#10** | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | [`/tools/entity-domain-consistency`](https://api.unitcostlab.com/tools/entity-domain-consistency) · B2B wire beneficiary, webmail spoofing, RDAP domain age, MX/SPF/DMARC & sanctions check. |
| **#11** | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | [`/tools/oss-package-health-audit`](https://api.unitcostlab.com/tools/oss-package-health-audit) · npm/PyPI OSV CVEs, slopsquatting, SPDX copyleft policy & OpenSSF Scorecard via deps.dev. |
| **#12** | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | [`/tools/shopify-catalog-diff`](https://api.unitcostlab.com/tools/shopify-catalog-diff) · Stateless Shopify catalog snapshot or public `/products.json` diff for price, promo & stock changes. |
| **#13** | `POST /v1/saas-pricing-diff` | `diff_saas_pricing` | `5 cr` (`$0.05`) | [`/tools/saas-pricing-diff`](https://api.unitcostlab.com/tools/saas-pricing-diff) · SaaS renewal cost delta, per-seat shift & quota shrinkflation detector. |
| **#14** | `POST /v1/job-board-verify` | `verify_job_board_listing` | `6 cr` (`$0.06`) | [`/tools/job-board-verify`](https://api.unitcostlab.com/tools/job-board-verify) · Cross-check job listings against official Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits. |
| **#15** | `POST /v1/ad-landing-drift` | `check_ad_landing_drift` | `6 cr` (`$0.06`) | [`/tools/ad-landing-drift`](https://api.unitcostlab.com/tools/ad-landing-drift) · Paid ad copy vs. landing page price, promo code & stock drift auditor. |
| **#16** | `POST /v1/unit-price-normalize` | `normalize_unit_prices` | `3 cr` (`$0.03`) | [`/tools/unit-price-normalize`](https://api.unitcostlab.com/tools/unit-price-normalize) · Multi-pack, weight, volume, shipping, tax & FX landed unit-price comparator. |
| **#17** | `POST /v1/citation-freshness-check` | `check_citation_freshness` | `5 cr` (`$0.05`) | [`/tools/citation-freshness-check`](https://api.unitcostlab.com/tools/citation-freshness-check) · RAG & web citation link-rot, paywall, redirect, quote & figure drift verifier. |
| **#18** | `POST /v1/local-hours-holiday-check` | `check_local_hours_holiday` | `3 cr` (`$0.03`) | [`/tools/local-hours-holiday-check`](https://api.unitcostlab.com/tools/local-hours-holiday-check) · Official site/JSON-LD store hours vs. map listings & regional holiday closure checker. |
| **#19** | `POST /v1/serp-intent-overlap` | `analyze_serp_intent_overlap` | `4 cr` (`$0.04`) | [`/tools/serp-intent-overlap`](https://api.unitcostlab.com/tools/serp-intent-overlap) · SERP URL/host intent overlap & merge-vs-split SEO keyword clustering. |
| **#20** | `POST /v1/cross-platform-topic-echo` | `analyze_cross_platform_topics` | `4 cr` (`$0.04`) | [`/tools/cross-platform-topic-echo`](https://api.unitcostlab.com/tools/cross-platform-topic-echo) · Cross-platform topic deduplication & independent signal echo check. |
| **#21** | `POST /v1/wholesale-1688-moq-margin-room` | `wholesale_1688_moq_margin_room` | `8 cr` (`$0.08`) | [`/tools/wholesale-1688-moq-margin-room`](https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room) · 1688 MOQ tiers, purchase ceiling & break-even sell-through calculator. |
| **#22** | `POST /v1/return-vs-rewrite-triage` | `return_vs_rewrite_triage` | `6 cr` (`$0.06`) | [`/tools/return-vs-rewrite-triage`](https://api.unitcostlab.com/tools/return-vs-rewrite-triage) · Return ticket, listing copy rewrite & batch inspection triage. |
| **#23** | `POST /v1/academic-citation-integrity` | `academic_citation_integrity` | `5 cr` (`$0.05`) | [`/tools/academic-citation-integrity`](https://api.unitcostlab.com/tools/academic-citation-integrity) · Academic DOI retraction, correction & study lineage audit. |
| **#24** | `POST /v1/local-review-inflection` | `local_review_inflection` | `4 cr` (`$0.04`) | [`/tools/local-review-inflection`](https://api.unitcostlab.com/tools/local-review-inflection) · Multi-branch review drop inflection & like-for-like menu price check. |
| **#25** | `POST /v1/eu-global-entity-kyb-graph` | `eu_global_entity_kyb_graph` | `8 cr` (`$0.08`) | [`/tools/eu-global-entity-kyb-graph`](https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph) · GLEIF LEI, EU VIES VAT & corporate parent lineage sanctions screening. |
| **#26** | `POST /v1/app-market-review-triage` | `app_market_review_triage` | `5 cr` (`$0.05`) | [`/tools/app-market-review-triage`](https://api.unitcostlab.com/tools/app-market-review-triage) · App release review triage by region, version & platform. |
| **#27** | `POST /v1/tutorial-faq-gap-falsifier` | `tutorial_faq_gap_falsifier` | `5 cr` (`$0.05`) | [`/tools/tutorial-faq-gap-falsifier`](https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier) · Challenge tutorial, FAQ & spare part documentation gaps with alias verification. |
| **#28** | `POST /v1/brand-channel-price-gap` | `brand_channel_price_gap` | `5 cr` (`$0.05`) | [`/tools/brand-channel-price-gap`](https://api.unitcostlab.com/tools/brand-channel-price-gap) · Brand vs. retail channel checkout price & availability gap comparison. |
| **#29** | `POST /v1/oss-major-upgrade-risk` | `oss_major_upgrade_risk` | `4 cr` (`$0.04`) | [`/tools/oss-major-upgrade-risk`](https://api.unitcostlab.com/tools/oss-major-upgrade-risk) · Major version upgrade breaking-change & reproduced blocker evidence audit. |
| **#30** | `POST /v1/place-dedupe-increment` | `place_dedupe_increment` | `4 cr` (`$0.04`) | [`/tools/place-dedupe-increment`](https://api.unitcostlab.com/tools/place-dedupe-increment) · Incremental place enrichment, exact identity matching & duplicate review. |
| **#31** | `POST /v1/customs-bol-budget-probe` | `customs_bol_budget_probe` | `4 cr` (`$0.04`) | [`/tools/customs-bol-budget-probe`](https://api.unitcostlab.com/tools/customs-bol-budget-probe) · Bill of lading search scope, HTS candidate & paid data cost preview. |
| **#32** | `POST /v1/ai-site-readiness-audit` | `ai_site_readiness_audit` | `5 cr` (`$0.05`) | [`/tools/ai-site-readiness-audit`](https://api.unitcostlab.com/tools/ai-site-readiness-audit) · AI crawler access, robots.txt, sitemap redirect & JSON-LD structured data audit. |
| **#33** | `POST /v1/collectible-bid-grading-suite` | `collectible_bid_grading_suite` | `8 cr` (`$0.08`) | [`/tools/collectible-bid-grading-suite`](https://api.unitcostlab.com/tools/collectible-bid-grading-suite) · Collectible net bids, PSA grading hurdles, blind-box recovery & refurb economics. |
| **#34** | `POST /v1/overseas-pain-to-sourcing-brief` | `overseas_pain_to_sourcing_brief` | `6 cr` (`$0.06`) | [`/tools/overseas-pain-to-sourcing-brief`](https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief) · Overseas buyer feedback deduplication, rights check & factory sample brief. |
| **#35** | `POST /v1/vehicle-recall-complaint-roi` | `vehicle_recall_complaint_roi` | `6 cr` (`$0.06`) | [`/tools/vehicle-recall-complaint-roi`](https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi) · Vehicle safety recall campaigns, pre-recall complaint gap & EV payback ROI. |
| **#36** | `POST /v1/food-allergen-recall-qa` | `food_allergen_recall_qa` | `5 cr` (`$0.05`) | [`/tools/food-allergen-recall-qa`](https://api.unitcostlab.com/tools/food-allergen-recall-qa) · Food listing allergen copy claims & recall lot QA. |
| **#37** | `POST /v1/music-catalog-split-audit` | `music_catalog_split_audit` | `5 cr` (`$0.05`) | [`/tools/music-catalog-split-audit`](https://api.unitcostlab.com/tools/music-catalog-split-audit) · Music recording ISRC identity, duplicate redelivery & artist page split audit. |
| **#38** | `POST /v1/outdoor-event-weather-guard` | `outdoor_event_weather_guard` | `4 cr` (`$0.04`) | [`/tools/outdoor-event-weather-guard`](https://api.unitcostlab.com/tools/outdoor-event-weather-guard) · US venue weather alert polygon, zone code & timezone overlap guard. |

### Asynchronous Scheduled Monitors (`6 Products · 11 Scenarios`, Prepaid Key Only)

Mounted under `GET /v1/monitors`, `POST /v1/monitors/preview`, `POST /v1/monitors/subscriptions`, and report claim/webhook routes on the hosted gateway (prepaid `Bearer ama_live_...` key only; `6–12 credits` per preview or first claim of each report version; repeat claims are `0 credits`):

- `geo-vs-seo-visibility-monitor` (`12 cr` / `$0.12`) — AI citations vs. organic search visibility (`2` scenarios)
- `funded-hiring-velocity-monitor` (`8 cr` / `$0.08`) — Post-funding & federal award hiring monitor (`2` scenarios)
- `sec-rumor-earnings-clock` (`6 cr` / `$0.06`) — SEC disclosure & earnings clock (`3` scenarios)
- `competitor-ad-angle-tracker` (`8 cr` / `$0.08`) — Competitor ad angles & brand search (`2` scenarios)
- `saas-churn-trigger-digest` (`8 cr` / `$0.08`) — SaaS switch & churn trigger digest (`1` scenario)
- `patent-prior-art-timeline` (`12 cr` / `$0.12`) — Patent public disclosure timeline (`1` scenario)

### Portal & Machine Discovery Routes

- **Interactive Studio Portal & Tool Directory**: [`https://api.unitcostlab.com`](https://api.unitcostlab.com) · [`/tools`](https://api.unitcostlab.com/tools) · [`/docs`](https://api.unitcostlab.com/docs) · [`/pricing`](https://api.unitcostlab.com/pricing)
- **Machine Discovery**: [`/openapi.json`](https://api.unitcostlab.com/openapi.json) · [`/monid-connector.json`](https://api.unitcostlab.com/monid-connector.json) · [`/.well-known/webmcp.json`](https://api.unitcostlab.com/.well-known/webmcp.json) · [`/llms.txt`](https://api.unitcostlab.com/llms.txt) · [`/sitemap.xml`](https://api.unitcostlab.com/sitemap.xml) · [`/healthz`](https://api.unitcostlab.com/healthz) · [`/v1/monitors`](https://api.unitcostlab.com/v1/monitors) · [`/v1/account/balance`](https://api.unitcostlab.com/v1/account/balance)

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

### 3. Local Development

```bash
npm install
npm run sync:hts          # Sync official USITC HTSUS SQLite schedule
npm run typecheck         # TypeScript strict check
npm run build             # Compile to dist/
npm test                  # Full regression suite
npm start                 # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimates and public-domain rule/sanctions/openFDA/OSV/RDAP/academic/recall/weather screening. Never fabricates lookups for WAF-restricted portals and does not constitute a binding CBP ruling or legal opinion.

Built by **[UnitCostLab](https://unitcostlab.com)**.
