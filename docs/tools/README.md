# UnitCostLab · Supporting API reference (v2.0.0)

[← Back to Main README](../../README.md) · [Live Interactive Portal](https://api.unitcostlab.com/tools) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json) · [Glama MCP](https://glama.ai/mcp/connectors?query=namespace%3Acom.unitcostlab.api) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.unitcostlab.api)

Use these data lookups and schedules alongside the [recipe guides](../recipes/README.md). A missing required feed returns HTTP 503 at zero charge.

## [Official data bases](https://api.unitcostlab.com/mcp/pack/data) (16)

67 built-in scenarios. These APIs use official data, versioned reference tables or public sources. Check the source and date in each result. Recorded Apify tasks for these tools: 24.

### Trade, Tariffs & Sourcing (3 APIs)

_US tariff schedules, import costs, China supplier checks and lab verification_

> **Dedicated Apify Store Actor:** [unitcostlab-trade-sourcing-mcp](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)

| # | Reference section | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#1** | [China to US Landed Cost, Tariff, Freight & Margin Calculator](#cn-us-landed-cost) | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | Sourcing agents, ERP pricing engines & US importers |
| **#4** | [China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](#china-supplier-audit) | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | Procurement agents, risk officers & B2B sourcing platforms |
| **#5** | [UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](#cert-lab-verify) | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | Marketplace gatekeepers, hardware importers & QA auditors |

### Compliance, Identity & Public Alerts (4 APIs)

_CPSC product checks, VAT and LEI records, employer ATS listings and US weather alerts_

> **Dedicated Apify Store Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)

| # | Reference section | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#3** | [US Product Compliance, CPSC eFiling & Listing Copy Linter](#us-compliance-guard) | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | Catalog QA pipelines, compliance teams & listing agents |
| **#14** | [Job Listing Official ATS & Remote Geo-Limit Verifier](#job-board-verify) | `POST /v1/job-board-verify` | `verify_job_board_listing` | `6 cr` (`$0.06`) | Job aggregators, career agents, recruiting ops & market researchers |
| **#25** | [LEI, EU VAT & Corporate Lineage Screening](#eu-global-entity-kyb-graph) | `POST /v1/eu-global-entity-kyb-graph` | `eu_global_entity_kyb_graph` | `8 cr` (`$0.08`) | Supplier onboarding and accounts payable teams |
| **#38** | [Venue weather alert overlap](#outdoor-event-weather-guard) | `POST /v1/outdoor-event-weather-guard` | `outdoor_event_weather_guard` | `4 cr` (`$0.04`) | US event operators and venue coordinators |

### Software, Mobile & Research (5 APIs)

_Package security, App Store reviews, web citations, academic DOIs and AI crawler access_

> **Dedicated Apify Store Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)

| # | Reference section | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#11** | [npm & PyPI Package Security (OSV), License & Health Gate](#oss-package-health-audit) | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | Coding agents, DevSecOps CI gates, engineering leads & legal reviewers |
| **#17** | [RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](#citation-freshness-check) | `POST /v1/citation-freshness-check` | `check_citation_freshness` | `5 cr` (`$0.05`) | AI research agents, RAG knowledge-base maintainers, editorial & compliance teams |
| **#23** | [Academic DOI Retraction & Study Lineage Audit](#academic-citation-integrity) | `POST /v1/academic-citation-integrity` | `academic_citation_integrity` | `5 cr` (`$0.05`) | Review authors, editors and reference managers |
| **#26** | [App release review triage by region and platform](#app-market-review-triage) | `POST /v1/app-market-review-triage` | `app_market_review_triage` | `5 cr` (`$0.05`) | Mobile QA and app store teams |
| **#32** | [AI crawler and structured data readiness](#ai-site-readiness-audit) | `POST /v1/ai-site-readiness-audit` | `ai_site_readiness_audit` | `5 cr` (`$0.05`) | Web publishers and SEO teams |

### Market, Pricing & Business Identity (4 APIs)

_Shopify catalogs, SaaS pricing, vendor domains and store hours_

> **Dedicated Apify Store Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)

| # | Reference section | REST Route | MCP Tool | Price | Target Audience |
| :-: | :--- | :--- | :--- | :---: | :--- |
| **#10** | [B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](#entity-domain-consistency) | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | B2B buyers, marketplace trust & safety teams, procurement & compliance agents |
| **#12** | [Shopify Store Catalog Price, Promo & Stockout Diff API](#shopify-catalog-diff) | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | DTC brands, pricing agents, merchandising analysts & automated store trackers |
| **#13** | [SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](#saas-pricing-diff) | `POST /v1/saas-pricing-diff` | `diff_saas_pricing` | `5 cr` (`$0.05`) | FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents |
| **#18** | [Local Business Hours vs. Map Conflict & Holiday Risk Checker](#local-hours-holiday-check) | `POST /v1/local-hours-holiday-check` | `check_local_hours_holiday` | `3 cr` (`$0.03`) | Local directory QA teams, field logistics dispatchers & travel/concierge agents |

## Asynchronous Scheduled Monitors (6 monitors · 11 Snapshot Scenarios)

> Mounted at [`GET https://api.unitcostlab.com/v1/monitors`](https://api.unitcostlab.com/v1/monitors) — prepaid Bearer API key only (`$0.00` on repeat claims and errors).

| # | Reference section | Monitor ID | Scenarios | Recipe run / snapshot | Target Audience |
| :-: | :--- | :--- | :---: | :---: | :--- |
| **M1** | [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) | `geo-vs-seo-visibility-monitor` | 2 | $0.25 / $0.12 | SEO agencies, editors and brand growth teams |
| **M2** | [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) | `funded-hiring-velocity-monitor` | 2 | $0.20 / $0.08 | Sales intelligence and government contracting teams |
| **M3** | [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) | `sec-rumor-earnings-clock` | 3 | $0.25 / $0.06 | Financial news desks, corporate researchers and investor relations teams |
| **M4** | [Competitor ad angles and brand search](#competitor-ad-angle-tracker) | `competitor-ad-angle-tracker` | 2 | $0.20 / $0.08 | Creative strategists and brand search teams |
| **M5** | [SaaS switch triggers](#saas-churn-trigger-digest) | `saas-churn-trigger-digest` | 1 | $0.25 / $0.08 | SaaS product and competitive research teams |
| **M6** | [Public disclosure timeline](#patent-prior-art-timeline) | `patent-prior-art-timeline` | 1 | $0.20 / $0.12 | R&D and patent search teams |

<a id="cn-us-landed-cost"></a>

## #1 China to US Landed Cost, Tariff, Freight & Margin Calculator

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/cn-us-landed-cost) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/cn-us-landed-cost.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcn-us-landed-cost/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/cn-us-landed-cost` (`calculate_cn_us_landed_cost`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/cn-us-landed-cost` (check current listing)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Cross-Border Trade & Customs  
> **Target Audience:** Sourcing agents, ERP pricing engines & US importers  
> **Latency Target:** <150ms deterministic / <3s Mode B · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

**Tags:** `customs` `tariff` `us-china-trade` `hts-code` `landed-cost` `import-duty` `section-301` `ad-cvd` `anti-circumvention` `uflpa` `cpsc-compliance` `freight-calculator` `profit-margin` `ecommerce-sourcing` `supply-chain`

### Supported Scenarios (4 Built-In Presets)

- **China to US Toy Tariff & CPSC Landed Cost (HTS 9503)** — Compute stacked 2026 Section 301 + 9903.05.31 duties, CBP MPF floor & CPSC flags for plush toys.
- **Playing Cards from China — Compare Three Freight Quotes and FOB Limits** — Compare sample express, air cargo and ocean LCL quotes for 500 decks. Include HMF and check a 30% contribution target on 480 sellable decks.
- **China Lithium Electronics & Transshipment AD/CVD Tariff Audit** — Screen electronics HTS codes, ocean HMF, UN38.3 hazmat flags, and VN/MY anti-circumvention risk.
- **Check the entry date against published tariff milestones** — Review a shipment crossing a US entry rule change. Keep the HTS snapshot rate distinct from future rules.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `hts_code` | string | No | minLen: `6`, maxLen: `16` | Use an exact 10-digit HTSUS code when possible. Supply hts_code or product_description. |
| `product_description` | string | No | minLen: `2`, maxLen: `400` | Product, material and use in English (5+ characters) or common Chinese sourcing terms (2+). |
| `origin_country` | enum (`CN`, `HK`) | No | default: `"CN"` | Export origin country code: CN (China) or HK (Hong Kong). |
| `destination_country` | enum (`US`) | No | default: `"US"` | Import destination country code (US). |
| `unit_fob_usd` | number \| string | **Yes** | — | USD per imported unit or factory CSV/TSV with freight bids. |
| `quantity` | integer | **Yes** | min: `1`, max: `10000000` | Imported units. Use pairs for a rate per pair. |
| `shipping_mode` | enum (`express_air`, `air_freight`, `ocean_lcl`, `ocean_fcl`) | No | default: `"express_air"` | Primary shipping mode: express_air, air_freight, ocean_lcl, or ocean_fcl. |
| `freight_usd` | number \| object ({ sku, lane, as_of, quotes_csv, broker_csv, ... }) \| null | No | — | USD total (zero explicit) or 2–4 FOB freight bids. With a sheet supply etd_date, omit freight_quotes_usd and compare_shipping. |
| `freight_quotes_usd` | object ({ express_air, air_freight, ocean_lcl, ocean_fcl }) | No | — | Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd. |
| `unit_weight_kg` | number | No | > `0`, max: `10000` | Packed gross kg per imported unit. |
| `net_weight_kg` | number | No | > `0`, max: `100000000000` | Shipment net kg, required for per-kg duties. Exclude packaging. |
| `metal_weight_pct` | number | No | min: `0`, max: `100` | Aggregate applicable metal weight % per article for US note 16(c). |
| `informational_material` | boolean | No | — | Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only. |
| `other_costs_usd` | number | No | min: `0`, max: `5000000` | Shipment non-dutiable insurance, broker, inland delivery and other costs outside freight. |
| `compare_shipping` | boolean | No | — | Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated. |
| `pricing` | object ({ sale_price_usd, target_margin_pct, selling_fee_pct, fulfillment_per_unit_usd, sellable_units }) | No | — | Set target_margin_pct for required price. Add sale_price_usd for contribution and separate FOB and freight ceilings. Fees plus margin must be below 100%. |
| `carton_cm` | object ({ length, width, height }) | No | — | Outer dimensions in cm of one packed carton. |
| `units_per_carton` | integer | No | min: `1`, max: `100000` | Units per carton. Omission with dimensions assumes a single carton. |
| `target_audience` | enum (`general`, `children_under_12`, `adult_collectible_14plus`) | No | default: `"general"` | Buyer age group: general, children_under_12, or adult_collectible_14plus (controls CPSC flags). |
| `material_flags` | array<enum (`steel`, `aluminum`, `lithium_battery`, `button_battery`, `wireless_rf`, `food_contact`, ...)> | No | default: `[]`, maxItems: `8` | Optional material flags affecting Section 232/301 or safety rules (e.g., steel, aluminum, lithium_battery). |
| `include_cpsc_recalls` | boolean | No | default: `true` | Set true to include live CPSC recall screening alongside tariff calculation. |
| `etd_date` | string | No | — | Departure date YYYY-MM-DD for transit alerts only. |
| `entry_date` | string | No | — | Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot. |
| `transshipment_country` | string | No | — | Transit country for anti-circumvention screening. Does not change origin. |
| `supplier_name` | string | No | minLen: `2`, maxLen: `200` | Factory or supplier for local DHS UFLPA and OFAC SDN snapshot checks. |
| `include_trade_remedy_radar` | boolean | No | default: `true` | Check AD/CVD order scope, transshipment and UFLPA sector risk. No AD/CVD duty is included. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cn-us-landed-cost" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "hts_code": "9504.40.0000",
  "origin_country": "CN",
  "destination_country": "US",
  "unit_fob_usd": 2.4,
  "quantity": 500,
  "shipping_mode": "express_air",
  "unit_weight_kg": 0.08,
  "carton_cm": {
    "length": 50,
    "width": 40,
    "height": 30
  },
  "units_per_carton": 100,
  "target_audience": "adult_collectible_14plus",
  "include_cpsc_recalls": false,
  "compare_shipping": true,
  "other_costs_usd": 150,
  "pricing": {
    "sale_price_usd": 12.99,
    "selling_fee_pct": 15,
    "fulfillment_per_unit_usd": 2.5,
    "sellable_units": 480,
    "target_margin_pct": 30
  }
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/cn-us-landed-cost` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/cn-us-landed-cost` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `calculate_cn_us_landed_cost`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "calculate_cn_us_landed_cost",
    "arguments": {
      "hts_code": "9504.40.0000",
      "origin_country": "CN",
      "destination_country": "US",
      "unit_fob_usd": 2.4,
      "quantity": 500,
      "shipping_mode": "express_air",
      "unit_weight_kg": 0.08,
      "carton_cm": {
        "length": 50,
        "width": 40,
        "height": 30
      },
      "units_per_carton": 100,
      "target_audience": "adult_collectible_14plus",
      "include_cpsc_recalls": false,
      "compare_shipping": true,
      "other_costs_usd": 150,
      "pricing": {
        "sale_price_usd": 12.99,
        "selling_fee_pct": 15,
        "fulfillment_per_unit_usd": 2.5,
        "sellable_units": 480,
        "target_margin_pct": 30
      }
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/cn-us-landed-cost` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-trade-sourcing-mcp](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [China to US Toy Tariff & CPSC Landed Cost (HTS 9503)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/china-to-us-toy-tariff-cpsc-landed-cost-hts-9503) (`unitcostlab-meta-api`)
- [China to US Playing Cards Freight Quotes & Margin Compare](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/china-to-us-playing-cards-freight-quotes-margin-compare) (`unitcostlab-trade-sourcing-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Trade, Tariffs & Sourcing

- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](#china-supplier-audit) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](#cert-lab-verify) (`24 cr` / `$0.24`)

<a id="us-compliance-guard"></a>

## #3 US Product Compliance, CPSC eFiling & Listing Copy Linter

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/us-compliance-guard) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/us-compliance-guard.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fus-compliance-guard/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/us-compliance-guard`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/us-compliance-guard` (`check_us_product_compliance`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/us-compliance-guard` (check current listing)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, Identity & Public Alerts · **Domain:** Product Safety & Marketplace Compliance  
> **Target Audience:** Catalog QA pipelines, compliance teams & listing agents  
> **Latency Target:** <50ms local / <3s live CPSC recall · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

**Tags:** `us-compliance` `cpsc-efiling` `amazon-compliance` `marketplace-compliance` `listing-linter` `epa-fifra` `fda-claims` `ftc-made-in-usa` `prop-65` `cpc-certificate` `cpsc-recalls` `ecommerce-sourcing`

### Supported Scenarios (3 Built-In Presets)

- **2026 CPSC eFiling & ACE PGA Field Readiness Audit** — Check entry date, route and missing fields. A new manufacturer can require a new CPC and registry version even when all three IDs are present.
- **Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)** — Pre-publish deterministic lint catching pesticide, disease, UL, Made-in-USA, and Prop 65 copy traps.
- **Screen active listings against a recalled model and lot** — Separate a matching lot from a replacement lot and unidentified listings. Verify the original notice before acting.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `change_documents` | object ({ previous_cpc, order, report, lab_accreditation, cpc, ... }) | No | — | Compare a children’s product factory change from redacted fields, CSV/TSV or one table. Dates YYYY-MM-DD, clauses separated by semicolons. Include Product ID and Certifier ID on the new CPC for reference filing. Directory scope is dated, not historical approval. No personal data. |
| `recall_watch` | object ({ notice_ref, listings }) | No | — | Compare seller listings to the caller-provided recall brand, model and lot_code on this request. Does not verify the notice. |
| `product_description` | string | **Yes** | minLen: `5`, maxLen: `400` | Product title, description, or US listing copy to screen for safety rules and restricted claims. |
| `hts_code` | string | No | — | Optional 6/8/10-digit USITC HTSUS code. |
| `upc` | string | No | — | 8-14 digit GTIN/UPC string preserving leading zeros. |
| `brand` | string | No | minLen: `1`, maxLen: `80` | Brand name used for CPSC SaferProducts recall matching. |
| `model` | string | No | minLen: `1`, maxLen: `80` | Product model or SKU identifier for targeted recall matching. |
| `lot_code` | string | No | minLen: `2`, maxLen: `60` | Product lot or batch. Compared locally only. Never supply customer or contact data. |
| `material_change` | enum (`component_only`, `component_scope_unknown`, `product_design`, `production_process`, `manufacturer`) | No | — | Change after certification that may affect compliance. component_only requires evidence that the effect is isolated. |
| `change_evidence` | array<enum (`scope_review`, `prior_reports`, `accepted_lab_retest`, `replacement_cpc`, `current_registry_version`)> | No | default: `[]`, maxItems: `5` | Names of evidence held for the current revision. No files or personal details. |
| `target_audience` | enum (`general`, `children_under_12`, `adult_collectible_14plus`) | No | default: `"general"` | Intended buyer segment: general, children_under_12 (triggers CPSC CPC), or adult_collectible_14plus. |
| `material_flags` | array<enum (`steel`, `aluminum`, `lithium_battery`, `button_battery`, `wireless_rf`, `food_contact`, ...)> | No | default: `[]`, maxItems: `9` | Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood). |
| `sales_channel` | enum (`amazon_us`, `shopify_us`, `tiktok_shop_us`, `general_import`) | No | default: `"amazon_us"` | Target US channel: amazon_us, shopify_us, tiktok_shop_us, or general_import. |
| `include_cpsc_recalls` | boolean | No | default: `true` | Set true to query live CPSC SaferProducts recalls alongside deterministic rule screening. |
| `entry_date` | string | No | format: `date` | US consumption entry or withdrawal date. Defaults to current UTC date. |
| `entry_route` | enum (`standard`, `ftz_withdrawal`, `international_mail`, `domestic`) | No | — | US customs entry pathway controlling CPSC eFiling effective dates: standard, ftz_withdrawal, international_mail, or domestic. |
| `pga_mode` | enum (`full`, `reference`) | No | default: `"full"` | CPSC ACE PGA message set mode: full or reference. |
| `pga_fields` | array<enum (`product_id`, `citation_codes`, `manufacture_date`, `manufacture_place`, `test_date`, `testing_lab`, ...)> | No | default: `[]`, maxItems: `7` | Field names already prepared. Do not submit actual contact information. |
| `listing_title` | string | No | minLen: `1`, maxLen: `300` | Optional Amazon/TikTok/Shopify listing title to lint for EPA FIFRA, FDA disease/approved, UL/FCC/Made-in-USA claim violations. |
| `bullet_points` | array<string> | No | maxItems: `10` | Optional listing bullet points to scan for prohibited claims & adult-collectible toy-keyword leaks. |
| `a_plus_text` | string | No | minLen: `1`, maxLen: `3000` | Optional A+ / PDP description text for deterministic copy-compliance linting. |
| `bom_materials` | array<string> | No | maxItems: `15` | Optional BOM materials (e.g. PVC, brass, polyurethane foam) for California Prop 65 2025-2028 named-chemical short-form warning checks. |
| `origin_country` | string | No | default: `"CN"` | 2-letter ISO manufacturing origin (triggers FTC Made in USA conflict if non-US origin claims Made in USA). |
| `target_states` | array<string> | No | default: `["CA"]`, maxItems: `10` | Target US destination states (defaults to ["CA"] for Prop 65 enforcement coverage). |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/us-compliance-guard" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
  "hts_code": "9504.40.0000",
  "upc": "019621412345",
  "target_audience": "adult_collectible_14plus",
  "material_flags": [
    "magnets"
  ],
  "sales_channel": "amazon_us",
  "include_cpsc_recalls": true
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/us-compliance-guard` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/us-compliance-guard` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `check_us_product_compliance`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_us_product_compliance",
    "arguments": {
      "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
      "hts_code": "9504.40.0000",
      "upc": "019621412345",
      "target_audience": "adult_collectible_14plus",
      "material_flags": [
        "magnets"
      ],
      "sales_channel": "amazon_us",
      "include_cpsc_recalls": true
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/us-compliance-guard` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Amazon Listing Copy Linter (EPA FIFRA, FDA, FTC & CA Prop 65)](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/amazon-listing-copy-linter-epa-fifra-fda-ftc-ca-prop-65) (`unitcostlab-compliance-legal-mcp`)
- [Screen active listings against a recalled model and lot](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/screen-active-listings-against-a-recalled-model-and-lot) (`unitcostlab-compliance-legal-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Compliance, Identity & Public Alerts

- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](#job-board-verify) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](#eu-global-entity-kyb-graph) (`8 cr` / `$0.08`)
- [#38 Venue weather alert overlap](#outdoor-event-weather-guard) (`4 cr` / `$0.04`)

<a id="china-supplier-audit"></a>

## #4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/china-supplier-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/china-supplier-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fchina-supplier-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/china-supplier-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/china-supplier-audit` (`audit_china_supplier`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/china-supplier-audit` (check current listing)  
> **Price:** `24 credits` (`$0.24` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Supply-Chain Due Diligence  
> **Target Audience:** Procurement agents, risk officers & B2B sourcing platforms  
> **Latency Target:** <50ms local / 4s GLEIF timeout · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit.

**Tags:** `china-sourcing` `hong-kong-supplier` `supplier-due-diligence` `uflpa-sanctions` `ofac-screening` `bis-entity-list` `uscc-validator` `gleif` `factory-audit` `trading-company-check` `supply-chain-risk`

### Supported Scenarios (2 Built-In Presets)

- **DHS UFLPA & OFAC SDN China Supplier Pre-Deposit Screen** — Compare seller, payee, exporter, factory and direct owners. Distinguish DHS and OFAC matches from BIS and CMIC review before a deposit.
- **China GB 32100 USCC & Factory vs. Trading Company Audit** — Compare a seller USCC with GLEIF legal names using verify_registration. Verify factory status, ownership and proxy exports separately.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `supplier_name` | string | **Yes** | minLen: `2`, maxLen: `200` | Primary Chinese or English legal name of the supplier/seller being audited. |
| `payment_documents` | object ({ invoice, registration, bank, wire, mandate, ... }) | No | — | Compare mainland corporate deposits locally. Redacted English/Chinese fields, one-record CSV/TSV or a single table. Use YYYY-MM-DD, USD/EUR/CNY/HKD and opaque beneficiary refs only. No account numbers, people or contact details. |
| `supplier_name_en` | string | No | minLen: `2`, maxLen: `200` | Optional English trade or legal name of the supplier for sanctions matching. |
| `beneficiary_name` | string | No | minLen: `2`, maxLen: `200` | Corporate payee only. No bank numbers. |
| `exporter_name` | string | No | minLen: `2`, maxLen: `200` | Named exporter of record if different from the seller (screens R13 proxy-export gaps). |
| `manufacturer_name` | string | No | minLen: `2`, maxLen: `200` | Actual manufacturing factory name if different from the trading company. |
| `beneficiary_uscc` | string | No | — | 18-digit China Unified Social Credit Code (GB 32100) of the payment beneficiary. |
| `exporter_uscc` | string | No | — | 18-digit China USCC of the exporter of record. |
| `manufacturer_uscc` | string | No | — | 18-digit China USCC of the manufacturing factory. |
| `verify_registration` | boolean | No | default: `false` | Send only the seller USCC to GLEIF. Compare current LEI legal names. Limited coverage, not GSXT. |
| `owners` | array<object ({ name, uscc, share_pct })> | No | minItems: `1`, maxItems: `8` | Direct corporate owners of the supplier, one row per owner. No individuals or indirect shares. Local screening only. |
| `include_trade_signals` | boolean | No | default: `false` | Opt in to send only the supplier name to Monid/Tendata for candidate and prior-year import-line counts. Requires configured gateway. |
| `uscc` | string | No | — | 18-character China Unified Social Credit Code (GB 32100-2015). |
| `city_or_address` | string | No | minLen: `2`, maxLen: `240` | Registered city, province, or factory address (screens high-risk regions). |
| `business_scope` | string | No | minLen: `2`, maxLen: `800` | Registered Chinese/English business scope text to distinguish factory vs trading company. |
| `product_category` | string | No | minLen: `2`, maxLen: `80` | Product category being sourced (flags high-scrutiny UFLPA/export-control sectors). |
| `claimed_certifications` | array<string> | No | default: `[]`, maxItems: `12` | List of certifications claimed by the supplier (e.g., ISO 9001, BSCI, UL). |
| `claimed_direct_us_exports` | boolean | No | default: `false` | Set true if the supplier claims direct US export history under its own license. |
| `provided_bol_count` | integer \| null | No | min: `0`, max: `100000` | Caller assertion only. Never verifies direct exporting. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/china-supplier-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "supplier_name": "东莞市华创精密模塑制造有限公司",
  "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
  "uscc": "91441900MA51ABCD10",
  "city_or_address": "Dongguan, Guangdong",
  "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
  "product_category": "molding",
  "claimed_certifications": [
    "ISO 9001",
    "BSCI"
  ],
  "claimed_direct_us_exports": false,
  "provided_bol_count": 0
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/china-supplier-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/china-supplier-audit` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `audit_china_supplier`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_china_supplier",
    "arguments": {
      "supplier_name": "东莞市华创精密模塑制造有限公司",
      "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
      "uscc": "91441900MA51ABCD10",
      "city_or_address": "Dongguan, Guangdong",
      "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
      "product_category": "molding",
      "claimed_certifications": [
        "ISO 9001",
        "BSCI"
      ],
      "claimed_direct_us_exports": false,
      "provided_bol_count": 0
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/china-supplier-audit` request without an API key to receive an `HTTP 402` quote for **$0.24 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-trade-sourcing-mcp](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [DHS UFLPA & OFAC SDN China Supplier Pre-Deposit Screen](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/dhs-uflpa-ofac-sdn-china-supplier-pre-deposit-screen) (`unitcostlab-meta-api`)
- [China GB 32100 USCC & Factory vs. Trading Company Audit](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/china-gb-32100-uscc-factory-vs-trading-company-audit) (`unitcostlab-trade-sourcing-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `24 credits` (`$0.24`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](#cn-us-landed-cost) (`12 cr` / `$0.12`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](#cert-lab-verify) (`24 cr` / `$0.24`)

<a id="cert-lab-verify"></a>

## #5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/cert-lab-verify) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/cert-lab-verify.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcert-lab-verify/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/cert-lab-verify`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/cert-lab-verify` (`verify_product_cert_and_lab`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/cert-lab-verify` (check current listing)  
> **Price:** `24 credits` (`$0.24` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Quality Assurance & Lab Forensics  
> **Target Audience:** Marketplace gatekeepers, hardware importers & QA auditors  
> **Latency Target:** <50ms local / <1.5s live openFDA · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists. $0.24/call ($0 on errors). Records alone do not authenticate PDFs; confirm marks on official portals.

**Tags:** `certificate-verification` `fake-certificate` `fda-510k` `fda-udi` `openfda` `fcc-id` `sdoc` `fcc-covered-list` `ul-2056` `cpsc-lab` `testing-lab-audit` `amazon-compliance` `supply-chain-fraud`

### Supported Scenarios (3 Built-In Presets)

- **UL 1642 vs. UL 2056 & FCC Lab Scope Mismatch Detector** — Check the UL scope for the finished product. Review FCC grants and the specific test site in the official directories.
- **Live openFDA 510(k) & Establishment Registration Cross-Check** — Compare establishment and authorization, then verify the exact primary DI, current distribution status and open recall notices.
- **Check an FDA 510(k) claim against a device record** — Flag a borrowed clearance number when the label model conflicts with the supplied record. Keep FDA verification separate.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mark_documents` | object ({ label, certificate, product_iq, authorization, fcc_grant, ... }) | No | — | Compare US finished-product marks from authorized redacted fields, copied headings, CSV/TSV, Markdown or one HTML table with a definition list. Keep As Of, Retrieved On and Source URL if present. Dates YYYY-MM-DD. No live portal authentication. |
| `device_record` | object ({ number, product_code, models, status }) | No | — | Caller-supplied 510(k) comparison record. A matching model is not independent FDA verification. |
| `product_type` | string | **Yes** | minLen: `2`, maxLen: `200` | Product description/category (e.g. 10000mAh portable lithium power bank with Bluetooth tracker). |
| `product_model` | string | No | minLen: `2`, maxLen: `80` | Exact label model for UL, FCC or FDA. Preserve leading zeroes and suffixes. |
| `fda_udi_di` | string | No | — | Primary GS1 UDI-DI from the base package. Exclude serial, lot, date and barcode application identifiers. |
| `fda_lot` | string | No | — | Lot on this device. Compared locally with explicit lots in an open FDA recall notice. |
| `include_udi_lookup` | boolean | No | — | Check public UDI and open recall records when given a model or primary DI. Defaults on with live FDA lookup. |
| `fda_product_code` | string | No | — | Three-letter FDA medical device product code (e.g., QKO) for live openFDA lookup. |
| `product_scope` | enum (`end_product`, `battery_cell_only`, `power_adapter_only`, `component_subassembly`) | No | default: `"end_product"` | What the certificate actually covers: end_product, battery_cell_only, power_adapter_only, or component_subassembly. |
| `has_wireless_rf` | boolean | No | default: `false` | Set true if the product contains Bluetooth, Wi-Fi, cellular, or other intentional RF emitters. |
| `claim_type` | enum (`test_report_only`, `certification_mark_listing`, `unknown`) | No | default: `"unknown"` | Evidence format presented: test_report_only, certification_mark_listing, or unknown. |
| `fcc_id` | string | No | minLen: `3`, maxLen: `40` | FCC ID (3 or 5-char Grantee Code + Product Code). |
| `fcc_authorization_type` | enum (`fcc_id`, `fcc_sdoc`, `unknown`) | No | default: `"unknown"` | Claimed FCC authorization path: fcc_id, fcc_sdoc, or unknown. |
| `ul_file_number` | string | No | minLen: `3`, maxLen: `30` | UL File Number (e.g. E123456). |
| `ul_standard` | string | No | minLen: `2`, maxLen: `40` | Claimed UL standard (e.g. UL 2056, UL 1642, UL 2849). |
| `fda_registration_number` | string | No | — | 7-12 digit FDA Establishment Registration or FEI number (queried live against official openFDA API). |
| `fda_510k_number` | string | No | — | 510(k), De Novo or original PMA number. BK requires manual CBER review. |
| `cpsc_lab_id` | string | No | — | 4-5 digit official CPSC Accepted Testing Lab ID. |
| `cpsc_scopes` | array<string> | No | minItems: `1`, maxItems: `8` | Exact rules or test clauses for cpsc_lab_id, such as 16 CFR 1501. Returns zero-based indices. |
| `lab_name` | string | No | minLen: `2`, maxLen: `160` | Testing laboratory name to check against FCC Covered List and CPSC accreditation. |
| `lab_country` | string | No | — | Two-letter ISO country code where the test lab is located. |
| `lab_accreditations` | array<string> | No | default: `[]`, maxItems: `8` | Claimed lab accreditations (e.g., ISO/IEC 17025, NVLAP, A2LA, CNAS). |
| `certificate_holder_name` | string | No | minLen: `2`, maxLen: `200` | Entity named as holder on the certificate or test report. |
| `listing_manufacturer_name` | string | No | minLen: `2`, maxLen: `200` | Manufacturer or brand entity listed on the product/marketplace. |
| `target_marketplace` | enum (`amazon_us`, `amazon_uk`, `tiktok_shop_us`, `us_customs_cbp`) | No | default: `"amazon_us"` | Target marketplace or authority: amazon_us, amazon_uk, tiktok_shop_us, or us_customs_cbp. |
| `include_live_fda_lookup` | boolean | No | default: `true` | Set true to query live openFDA registration, 510(k), UDI, and recall endpoints. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cert-lab-verify" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product_type": "10000mAh portable lithium power bank with Bluetooth tracker",
  "product_scope": "end_product",
  "has_wireless_rf": true,
  "claim_type": "certification_mark_listing",
  "fcc_authorization_type": "fcc_sdoc",
  "ul_standard": "UL 1642",
  "lab_name": "Shenzhen Huatongwei Testing Lab",
  "lab_country": "CN",
  "lab_accreditations": [
    "CNAS"
  ],
  "certificate_holder_name": "Dongguan Xinyuan Energy Co., Ltd.",
  "listing_manufacturer_name": "ApexVolt USA Brand LLC",
  "target_marketplace": "amazon_us",
  "include_live_fda_lookup": false
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/cert-lab-verify` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/cert-lab-verify` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `verify_product_cert_and_lab`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "verify_product_cert_and_lab",
    "arguments": {
      "product_type": "10000mAh portable lithium power bank with Bluetooth tracker",
      "product_scope": "end_product",
      "has_wireless_rf": true,
      "claim_type": "certification_mark_listing",
      "fcc_authorization_type": "fcc_sdoc",
      "ul_standard": "UL 1642",
      "lab_name": "Shenzhen Huatongwei Testing Lab",
      "lab_country": "CN",
      "lab_accreditations": [
        "CNAS"
      ],
      "certificate_holder_name": "Dongguan Xinyuan Energy Co., Ltd.",
      "listing_manufacturer_name": "ApexVolt USA Brand LLC",
      "target_marketplace": "amazon_us",
      "include_live_fda_lookup": false
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/cert-lab-verify` request without an API key to receive an `HTTP 402` quote for **$0.24 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-trade-sourcing-mcp](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Live openFDA 510(k) & Establishment Registration Cross-Check](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/live-openfda-510-k-establishment-registration-cross-check) (`unitcostlab-meta-api`)
- [UL 1642 vs. UL 2056 & FCC Lab Scope Mismatch Detector](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/ul-1642-vs-ul-2056-fcc-lab-scope-mismatch-detector) (`unitcostlab-trade-sourcing-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `24 credits` (`$0.24`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](#cn-us-landed-cost) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](#china-supplier-audit) (`24 cr` / `$0.24`)

<a id="entity-domain-consistency"></a>

## #10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/entity-domain-consistency) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/entity-domain-consistency.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fentity-domain-consistency/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/entity-domain-consistency`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/entity-domain-consistency` (`check_entity_domain_consistency`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/entity-domain-consistency` (check current listing)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Business Identity · **Domain:** Counterparty & Vendor Risk Verification  
> **Target Audience:** B2B buyers, marketplace trust & safety teams, procurement & compliance agents  
> **Latency Target:** <50ms local / <4s live RDAP+DNS · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization.

**Tags:** `vendor-verification` `counterparty-due-diligence` `bec-fraud` `wire-verification` `rdap-domain-age` `email-domain-check` `dns-dmarc` `payee-mismatch` `ofac-sanctions` `kyb` `b2b-risk`

### Supported Scenarios (4 Built-In Presets)

- **Changed Payment Instructions and Beneficiary Check** — Compare the beneficiary and Reply-To domain with vendor records. A bank change warrants a call to a known number.
- **Pre-Contract Vendor DNS Mail Posture & DHS/OFAC Sanctions Check** — Request fresh RDAP, MX, SPF and DMARC results. Stop if required evidence is missing. No payment authorization.
- **Replay a mail domain SPF lookup budget** — Count SPF terms including nested includes. Distinguish incomplete DNS snapshots, cycles and paths above ten lookups.
- **Review brand lookalikes after excluding authorized sites** — Compare observed domains with the verified store. A similar spelling warrants review, not a fraud finding.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `spf_snapshot` | array<object ({ domain, record })> | No | minItems: `1`, maxItems: `16` | One SPF policy per domain including dependencies. Replay the maximum DNS term count for the sender without querying DNS. |
| `brand_watch` | object ({ authorized, observed }) | No | — | Screen supplied domain observations. An authorized host must match exactly. Omit unavailable certificate observations. |
| `claimed_entity_name` | string | **Yes** | minLen: `2`, maxLen: `200` | Legal or trading name of the vendor claiming payment or issuing the invoice. |
| `website_domain` | string | No | minLen: `3`, maxLen: `253` | Official vendor website domain (e.g., acme-industrial.com) for RDAP age and DNS checks. |
| `contact_email` | string | No | maxLen: `160`, format: `email` | Sender or Reply-To email address from the invoice or wire-change email. |
| `reply_to_domain` | string | No | minLen: `3`, maxLen: `253` | Domain from the Reply-To header. Compared locally with the website or sender. Do not send the message or mailbox. |
| `payee_or_beneficiary_name` | string | No | minLen: `2`, maxLen: `200` | Beneficiary entity name on the wire instruction if different from claimed_entity_name. |
| `payee_name` | string | No | minLen: `2`, maxLen: `200` | Legacy alias for payee_or_beneficiary_name. |
| `previous_verified_payee_name` | string | No | minLen: `2`, maxLen: `200` | Payee in the independently verified vendor record. |
| `previous_verified_domain` | string | No | minLen: `3`, maxLen: `253` | Previously verified vendor domain, independent of the latest message. |
| `bank_details_changed` | boolean | No | — | Change flag only. Never submit account numbers or banking credentials. |
| `payment_records` | object ({ vendor, bill, instruction, callback }) | No | — | AP exports with opaque IDs only. Vendor master verified before request (365d), immutable destination key per bank instruction, invoice open balance before pending orders (capture after request, 24h), proposed order (72h) and optional independent callback (24h). Use identical monetary minor units. Never include bank or phone numbers. |
| `ap_exports` | object | No | — | One authorized ledger, opaque IDs. Supply order_ref, as_of and CSV/TSV files. vendors: vendor_id,vendor_name,domain,destination_id,contact_id,verified_at. bills: vendor_id,invoice_id,currency,open_balance and pending_count or pending_total if no matching orders. pending: vendor_id,invoice_id,payment_id,currency,amount. instructions: pending columns plus beneficiary_name,destination_id,requested_at. Optional callbacks: instruction columns plus contact_id,confirmed_at. Bills before pending and complete pending file at as_of, unique IDs. No bank details or personal contacts. |
| `require_live_evidence` | boolean | No | default: `false` | Bypass cached lookups and return 503 if RDAP age, mail DNS or the requested website check is unavailable. |
| `claimed_country` | string | No | — | Two-letter ISO country code where the vendor claims to be incorporated. |
| `claimed_founded_year` | integer | No | min: `1850`, max: `2030` | Four-digit founding year claimed by the vendor (cross-checked against RDAP registration age). |
| `claimed_certifications` | array<string> | No | default: `[]`, maxItems: `10` | Optional vendor certifications or registrations claimed on the invoice/website. |
| `include_live_checks` | boolean | No | — | Run public lookups if website_domain is provided. Defaults to true. |
| `run_live_checks` | boolean | No | — | Legacy alias for include_live_checks. |
| `include_website_probe` | boolean | No | default: `true` | Set true to fetch public website metadata under SSRF guard alongside RDAP/DNS checks. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/entity-domain-consistency" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
  "website_domain": "brightcore-precision.com",
  "contact_email": "sales.brightcore@gmail.com",
  "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
  "claimed_country": "CN",
  "claimed_founded_year": 2009,
  "include_live_checks": false,
  "include_website_probe": false
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/entity-domain-consistency` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/entity-domain-consistency` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `check_entity_domain_consistency`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_entity_domain_consistency",
    "arguments": {
      "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
      "website_domain": "brightcore-precision.com",
      "contact_email": "sales.brightcore@gmail.com",
      "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
      "claimed_country": "CN",
      "claimed_founded_year": 2009,
      "include_live_checks": false,
      "include_website_probe": false
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/entity-domain-consistency` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Pre-Contract Vendor DNS Mail Posture & DHS/OFAC Sanctions Check](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/pre-contract-vendor-dns-mail-posture-dhs-ofac-sanctions-check) (`unitcostlab-meta-api`)
- [Changed Payment Instructions and Beneficiary Check](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/changed-payment-instructions-and-beneficiary-check) (`unitcostlab-ecommerce-intel-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Market, Pricing & Business Identity

- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](#shopify-catalog-diff) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](#saas-pricing-diff) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](#local-hours-holiday-check) (`3 cr` / `$0.03`)

<a id="oss-package-health-audit"></a>

## #11 npm & PyPI Package Security (OSV), License & Health Gate

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/oss-package-health-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/oss-package-health-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Foss-package-health-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/oss-package-health-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/oss-package-health-audit` (`audit_oss_package_health`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/oss-package-health-audit` (check current listing)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** Software Supply Chain & Dependency Due Diligence  
> **Target Audience:** Coding agents, DevSecOps CI gates, engineering leads & legal reviewers  
> **Latency Target:** <25ms offline / <3s live OSV+registry · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees.

**Tags:** `oss-security` `osv-vulnerabilities` `cve-check` `license-compliance` `spdx-license` `slopsquatting` `npm-audit` `pypi-audit` `openssf-scorecard` `software-supply-chain` `coding-agent-guardrail`

### Supported Scenarios (8 Built-In Presets)

- **npm Install Decision from Offline Evidence ($0.04)** — Compare two synthetic package snapshots against the license policy, reported advisories and maintenance evidence.
- **PyPI Dependency OSV Vulnerability & Copyleft CI Audit** — Audit installed and candidate releases together. Look for the nearest stable version that passed this check.
- **Review a runtime after standard support ends** — Separate community support from confirmed extended coverage before rebuilding a release image.
- **Screen a mixed npm and PyPI SBOM before release** — Route incomplete metadata to review and flag restricted licenses against a commercial build policy.
- **Review locked Rust crates in a mixed release** — Check exact Cargo.lock versions for yanks and distinguish missing advisory coverage from a clean snapshot.
- **Verify whether a package has moved or lost maintenance** — Distinguish a documented migration from an archived repository with no verified successor.
- **Compare feature availability across two SDKs** — Use official release notes to assess a feature gap without comparing unrelated language version numbers.
- **Compare launch mentions with package downloads** — Use equal windows around a release and disregard renamed packages and mirrored download counts. Trends do not prove adoption.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `release_checks` | object ({ as_of, runtimes, cargo_locks, repositories, sdk_feature, ... }) | No | — | Supplement the package gate with caller-provided release evidence. Package indexes are zero-based. |
| `packages` | array<object ({ ecosystem, name, version, provided_metadata })> | No | minItems: `1`, maxItems: `10` | Up to ten exact releases. Omit for explicit live npm lock checks to screen registry defaults for blocked pins in remaining slots. |
| `npm_lock` | object | No | — | Raw package-lock.json v2 or v3, up to 128 paths. Supply node_version and explicitly opt in or out of live lookup. Public npm only, omit all secrets. Test one direct replacement at a time. |
| `npm_evidence` | object | No | — | Offline with npm_lock, omit packages. One small public npm packument (registry, registry_at), paired OSV querybatch (osv_request, osv_response, osv_at), optional deps_dev {checked_at,versionbatch,projectbatch}. Include the locked version. Times use ISO offsets. No tokens. |
| `node_version` | string | No | maxLen: `64` | Target Node.js runtime version (e.g., 22.12.0) to check engine compatibility for npm packages. |
| `python_version` | string | No | maxLen: `64` | Target Python runtime version (e.g., 3.12) to check Requires-Python compatibility for PyPI packages. |
| `allow_copyleft` | boolean | No | default: `false` | Set false (default) to flag GPL/AGPL/LGPL copyleft SPDX licenses as policy violations. |
| `max_stale_days` | integer | No | default: `730`, min: `30`, max: `3650` | Maximum acceptable days since last release before flagging a package as stale/unmaintained. |
| `min_openssf_score` | number | No | default: `4.5`, min: `0`, max: `10` | Minimum acceptable OpenSSF Scorecard score (0–10) from deps.dev. |
| `include_live_lookup` | boolean | No | — | Defaults to true. Set false for caller snapshots only. Never submit private names for live checks. |
| `extended_report` | boolean | No | default: `false` | Allow up to 16 KiB for a large batch. The default is 6 KiB. Unrepresentable reports return 413 without a charge. |
| `live_lookup` | boolean | No | — | Legacy alias for include_live_lookup. |
| `license_policy` | const (`"commercial_permissive_only"`) | No | — | Legacy alias for allow_copyleft=false. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/oss-package-health-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "allow_copyleft": false,
  "max_stale_days": 730,
  "include_live_lookup": false,
  "packages": [
    {
      "ecosystem": "npm",
      "name": "synthetic-schema-demo",
      "version": "3.24.2",
      "provided_metadata": {
        "latest_version": "3.24.2",
        "license": "MIT",
        "last_published_date": "2026-02-10",
        "deprecated": false,
        "maintainer_count": 4,
        "openssf_score": 7.4,
        "known_vulns": []
      }
    },
    {
      "ecosystem": "npm",
      "name": "synthetic-legacy-pdf-demo",
      "version": "1.0.2",
      "provided_metadata": {
        "latest_version": "1.0.2",
        "license": "AGPL-3.0-only",
        "last_published_date": "2022-04-15",
        "deprecated": true,
        "maintainer_count": 1,
        "openssf_score": 3.1,
        "known_vulns": [
          {
            "id": "GHSA-demo-9912",
            "severity": "HIGH",
            "fixed_version": "2.0.0"
          }
        ]
      }
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/oss-package-health-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/oss-package-health-audit` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `audit_oss_package_health`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_oss_package_health",
    "arguments": {
      "allow_copyleft": false,
      "max_stale_days": 730,
      "include_live_lookup": false,
      "packages": [
        {
          "ecosystem": "npm",
          "name": "synthetic-schema-demo",
          "version": "3.24.2",
          "provided_metadata": {
            "latest_version": "3.24.2",
            "license": "MIT",
            "last_published_date": "2026-02-10",
            "deprecated": false,
            "maintainer_count": 4,
            "openssf_score": 7.4,
            "known_vulns": []
          }
        },
        {
          "ecosystem": "npm",
          "name": "synthetic-legacy-pdf-demo",
          "version": "1.0.2",
          "provided_metadata": {
            "latest_version": "1.0.2",
            "license": "AGPL-3.0-only",
            "last_published_date": "2022-04-15",
            "deprecated": true,
            "maintainer_count": 1,
            "openssf_score": 3.1,
            "known_vulns": [
              {
                "id": "GHSA-demo-9912",
                "severity": "HIGH",
                "fixed_version": "2.0.0"
              }
            ]
          }
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/oss-package-health-audit` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [npm Install Decision from Offline Evidence ($0.04)](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/npm-install-decision-from-offline-evidence-0-04) (`unitcostlab-devops-software-mcp`)
- [End-of-Life Runtime Support & OSV Security Risk Audit](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/end-of-life-runtime-support-osv-security-risk-audit) (`unitcostlab-devops-software-mcp`)
- [Screen a mixed npm and PyPI SBOM before release](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/screen-a-mixed-npm-and-pypi-sbom-before-release) (`unitcostlab-devops-software-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Software, Mobile & Research

- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](#citation-freshness-check) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](#academic-citation-integrity) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](#app-market-review-triage) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](#ai-site-readiness-audit) (`5 cr` / `$0.05`)

<a id="shopify-catalog-diff"></a>

## #12 Shopify Store Catalog Price, Promo & Stockout Diff API

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/shopify-catalog-diff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/shopify-catalog-diff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fshopify-catalog-diff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/shopify-catalog-diff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/shopify-catalog-diff` (`diff_shopify_catalog`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/shopify-catalog-diff` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Business Identity · **Domain:** E-Commerce Competitive Intelligence & Catalog Monitoring  
> **Target Audience:** DTC brands, pricing agents, merchandising analysts & automated store trackers  
> **Latency Target:** <25ms snapshot / <3s live /products.json · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs. Supply baseline_products and current_products arrays (or authorized store_domain). Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot. $0.05/call ($0 on errors). Single market/currency; partial pages suppress unconfirmed removals.

**Tags:** `shopify-diff` `shopify-products-json` `competitor-monitoring` `price-tracking` `price-drop-detector` `variant-tracking` `stockout-alerts` `restock-monitor` `ecommerce-intelligence` `catalog-snapshot` `dtc-analytics`

### Supported Scenarios (2 Built-In Presets)

- **Shopify Competitor Price Drop, Promo & Stockout Diff ($0.05)** — Separate in-stock price cuts from reference-only promotions. Compare the same variants across complete snapshots.
- **Shopify Storefront API Baseline for the Next Catalog Diff** — Normalize a Storefront API export for replay. For a public page, replace current_products with store_domain.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `verify_missing` | const (`true`) | No | — | Authorize one direct GET for the first missing numeric variant. Supply comparable dated captures, or a single-line prior order and matching store_domain to check its product link without a current catalog. Never establishes permanent removal. |
| `merchant_check` | object | No | — | Own store only. {captured_at,market,fee_bps,minimum_margin_bps,fixed_cost_minor,data:{shop:{primaryDomain:{host},currencyCode},nodes:[{id,price,inventoryQuantity,inventoryItem:{unitCost:{amount,currencyCode}},product:{id,status,publishedOnPublication}}]}}. Up to six Admin variants, 24h max age. For a single Admin capture supply store_domain, omit both catalogs, request availableForSale or sellableOnlineQuantity and contextualPricing(context:{country:market}){price{amount currencyCode}}. Optional single offer {store_domain,market,captured_at,product_id,variant_id,price,currency} with matching GIDs within 1h. |
| `store_domain` | string | No | minLen: `3`, maxLen: `253` | For a store you may check. Without a current capture, fetch one public /products.json page, or one authorized product page for a single-line order. An Admin-only margin check stays offline. |
| `baseline_products` | array<object ({ id, handle, title, vendor, product_type, ... })> \| object ({ __typename, pageInfo, nodes, edges }) \| object ({ pages }) \| object ({ data, extensions }) \| object ({ events }) \| string | No | — | Prior Shopify products array (or Storefront API data.products / compact snapshot) used as the diff baseline. |
| `baseline_context` | object ({ store_domain, shop, market, currency, captured_at, ... }) | No | — | Copy current_context together with the previous compact_current_snapshot. |
| `current_products` | array<object ({ id, handle, title, vendor, product_type, ... })> \| object ({ __typename, pageInfo, nodes, edges }) \| object ({ pages }) \| object ({ data, extensions }) | No | — | Structured object input for current products. |
| `current_context` | object ({ store_domain, shop, market, currency, captured_at, ... }) | No | — | Caller-declared scope. For live reads, capture time and coverage are determined by the service. |
| `limit` | integer | No | default: `50`, min: `1`, max: `100` | Live product limit, a single bounded page. |
| `price_change_threshold_pct` | number | No | default: `0.5`, min: `0`, max: `100` | Minimum percentage price delta required before reporting a variant price change (default 0). |
| `include_compact_snapshot` | boolean | No | default: `false` | Return whole products with their coverage context. Use true for the first caller-provided capture. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/shopify-catalog-diff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "price_change_threshold_pct": 1,
  "baseline_context": {
    "currency": "USD",
    "market": "US",
    "complete": true
  },
  "current_context": {
    "currency": "USD",
    "market": "US",
    "complete": true
  },
  "baseline_products": [
    {
      "id": "p-1",
      "handle": "merino-runner-black",
      "title": "Merino Runner — Obsidian Black",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-9",
          "title": "US 9",
          "price": "110.00",
          "compare_at_price": null,
          "available": true
        },
        {
          "id": "v-10",
          "title": "US 10",
          "price": "110.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    },
    {
      "id": "p-2",
      "handle": "canvas-slip-sand",
      "title": "Canvas Slip-On — Sand",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-s9",
          "title": "US 9",
          "price": "88.00",
          "compare_at_price": null,
          "available": false
        }
      ]
    }
  ],
  "current_products": [
    {
      "id": "p-1",
      "handle": "merino-runner-black",
      "title": "Merino Runner — Obsidian Black",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-9",
          "title": "US 9",
          "price": "95.00",
          "compare_at_price": "110.00",
          "available": true
        },
        {
          "id": "v-10",
          "title": "US 10",
          "price": "110.00",
          "compare_at_price": null,
          "available": false
        }
      ]
    },
    {
      "id": "p-2",
      "handle": "canvas-slip-sand",
      "title": "Canvas Slip-On — Sand",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-s9",
          "title": "US 9",
          "price": "92.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    },
    {
      "id": "p-3",
      "handle": "trail-knit-olive",
      "title": "Trail Knit Waterproof — Olive",
      "vendor": "StrideLab",
      "variants": [
        {
          "id": "v-t10",
          "title": "US 10",
          "price": "138.00",
          "compare_at_price": null,
          "available": true
        }
      ]
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/shopify-catalog-diff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/shopify-catalog-diff` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `diff_shopify_catalog`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "diff_shopify_catalog",
    "arguments": {
      "price_change_threshold_pct": 1,
      "baseline_context": {
        "currency": "USD",
        "market": "US",
        "complete": true
      },
      "current_context": {
        "currency": "USD",
        "market": "US",
        "complete": true
      },
      "baseline_products": [
        {
          "id": "p-1",
          "handle": "merino-runner-black",
          "title": "Merino Runner — Obsidian Black",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-9",
              "title": "US 9",
              "price": "110.00",
              "compare_at_price": null,
              "available": true
            },
            {
              "id": "v-10",
              "title": "US 10",
              "price": "110.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        },
        {
          "id": "p-2",
          "handle": "canvas-slip-sand",
          "title": "Canvas Slip-On — Sand",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-s9",
              "title": "US 9",
              "price": "88.00",
              "compare_at_price": null,
              "available": false
            }
          ]
        }
      ],
      "current_products": [
        {
          "id": "p-1",
          "handle": "merino-runner-black",
          "title": "Merino Runner — Obsidian Black",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-9",
              "title": "US 9",
              "price": "95.00",
              "compare_at_price": "110.00",
              "available": true
            },
            {
              "id": "v-10",
              "title": "US 10",
              "price": "110.00",
              "compare_at_price": null,
              "available": false
            }
          ]
        },
        {
          "id": "p-2",
          "handle": "canvas-slip-sand",
          "title": "Canvas Slip-On — Sand",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-s9",
              "title": "US 9",
              "price": "92.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        },
        {
          "id": "p-3",
          "handle": "trail-knit-olive",
          "title": "Trail Knit Waterproof — Olive",
          "vendor": "StrideLab",
          "variants": [
            {
              "id": "v-t10",
              "title": "US 10",
              "price": "138.00",
              "compare_at_price": null,
              "available": true
            }
          ]
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/shopify-catalog-diff` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Shopify Competitor Price Drop, Promo & Stockout Diff ($0.05)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/shopify-competitor-price-drop-promo-stockout-diff-0-05) (`unitcostlab-meta-api`)
- [Shopify Storefront API Baseline for the Next Catalog Diff](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/shopify-storefront-api-baseline-for-the-next-catalog-diff) (`unitcostlab-ecommerce-intel-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Market, Pricing & Business Identity

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](#entity-domain-consistency) (`8 cr` / `$0.08`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](#saas-pricing-diff) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](#local-hours-holiday-check) (`3 cr` / `$0.03`)

<a id="saas-pricing-diff"></a>

## #13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/saas-pricing-diff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/saas-pricing-diff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fsaas-pricing-diff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/saas-pricing-diff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/saas-pricing-diff` (`diff_saas_pricing`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/saas-pricing-diff` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Business Identity · **Domain:** SaaS FinOps & Competitive Pricing Intelligence  
> **Target Audience:** FinOps monitors, B2B buyers, SaaS analysts & competitive tracking agents  
> **Latency Target:** <25ms snapshot / <4s live pricing URL · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. Returns annual cost delta, target discount, tier alerts and optional seat savings. $0.05/call ($0 on errors). Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.

**Tags:** `saas-pricing` `pricing-diff` `saas-renewal` `seat-pricing` `pricing-monitor` `b2b-software` `procurement` `finops` `competitive-intelligence` `shrinkflation`

### Supported Scenarios (4 Built-In Presets)

- **SaaS Flat-to-Seat Pricing Shift & Quota Shrinkflation Diff ($0.05)** — Detect a hidden flat-workspace to per-seat shift, removed Free tier, and 50% event quota cut for a 4-seat team.
- **Extract Structured SaaS Pricing Tiers from HTML/Text Snapshot** — Normalize raw pricing HTML into a structured compact snapshot ready for recurring weekly or monthly diffs.
- **Reconcile a SaaS renewal against a graduated invoice** — Track a renamed plan, recompute the same usage at both rates and isolate offsetting errors on invoice lines.
- **Renewal seat reduction limit** — Check the reduction limit, reusable inventory and assignments for review.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `seat_review` | object ({ purchased, minimum, as_of, notify_by, candidates }) | No | — | Optional inactive seat review. Supply both plan snapshots, the purchased count, contract minimum, cutoff and anonymous candidates. Benchmark seats must equal purchased. |
| `as_of_at` | string | No | format: `date-time` | Replay instant for invoice verification. |
| `response_detail` | enum (`auto`, `full`) | No | default: `"auto"` | Auto keeps decisions and workload amounts within 12 KiB. For very large caller snapshots meta.snapshot_ref points back to current.plans. Full includes every field. |
| `vendor_name` | string | No | minLen: `1`, maxLen: `120` | Optional SaaS vendor name for report clarity. |
| `baseline` | object ({ captured_at, stripe_invoice_json, billing_text, pricing_url, page_html, ... }) | No | — | Earlier pricing snapshot. Supply the last compact_current_snapshot as baseline.plans. Omit for an initial page extraction. |
| `current` | object ({ captured_at, stripe_invoice_json, billing_text, pricing_url, page_html, ... }) | **Yes** | — | Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction. |
| `workload_benchmark` | object ({ seats, billing_cycle, target_plan_name, target_plan_id, monthly_usage, ... }) | No | — | Benchmark the same seats, billing cycle and optional monthly usage. Without usage, costs cover the base subscription only. |
| `include_compact_snapshot` | boolean | No | default: `true` | Return normalized current plans array so stateless callers can store and diff next period. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/saas-pricing-diff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "vendor_name": "CloudMetrics AI",
  "workload_benchmark": {
    "seats": 4,
    "billing_cycle": "monthly",
    "target_plan_name": "Starter"
  },
  "baseline": {
    "captured_at": "2026-09-01",
    "plans": [
      {
        "name": "Free",
        "monthly_price_usd": 0,
        "billing_unit": "free",
        "included_usage_limit": 5000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Starter",
        "monthly_price_usd": 29,
        "annual_price_usd": 24,
        "billing_unit": "flat_workspace",
        "included_seats": 5,
        "included_usage_limit": 100000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Pro",
        "monthly_price_usd": 99,
        "annual_price_usd": 82,
        "billing_unit": "flat_workspace",
        "included_usage_limit": 500000,
        "usage_metric_label": "events/mo"
      }
    ]
  },
  "current": {
    "captured_at": "2026-12-18",
    "plans": [
      {
        "name": "Starter",
        "monthly_price_usd": 25,
        "annual_price_usd": 21,
        "billing_unit": "per_seat",
        "included_seats": 1,
        "included_usage_limit": 50000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Pro",
        "monthly_price_usd": 129,
        "annual_price_usd": 115,
        "billing_unit": "flat_workspace",
        "included_usage_limit": 400000,
        "usage_metric_label": "events/mo"
      },
      {
        "name": "Enterprise",
        "monthly_price_usd": null,
        "billing_unit": "custom_sales",
        "contact_sales_only": true
      }
    ]
  },
  "include_compact_snapshot": true
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/saas-pricing-diff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/saas-pricing-diff` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `diff_saas_pricing`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "diff_saas_pricing",
    "arguments": {
      "vendor_name": "CloudMetrics AI",
      "workload_benchmark": {
        "seats": 4,
        "billing_cycle": "monthly",
        "target_plan_name": "Starter"
      },
      "baseline": {
        "captured_at": "2026-09-01",
        "plans": [
          {
            "name": "Free",
            "monthly_price_usd": 0,
            "billing_unit": "free",
            "included_usage_limit": 5000,
            "usage_metric_label": "events/mo"
          },
          {
            "name": "Starter",
            "monthly_price_usd": 29,
            "annual_price_usd": 24,
            "billing_unit": "flat_workspace",
            "included_seats": 5,
            "included_usage_limit": 100000,
            "usage_metric_label": "events/mo"
          },
          {
            "name": "Pro",
            "monthly_price_usd": 99,
            "annual_price_usd": 82,
            "billing_unit": "flat_workspace",
            "included_usage_limit": 500000,
            "usage_metric_label": "events/mo"
          }
        ]
      },
      "current": {
        "captured_at": "2026-12-18",
        "plans": [
          {
            "name": "Starter",
            "monthly_price_usd": 25,
            "annual_price_usd": 21,
            "billing_unit": "per_seat",
            "included_seats": 1,
            "included_usage_limit": 50000,
            "usage_metric_label": "events/mo"
          },
          {
            "name": "Pro",
            "monthly_price_usd": 129,
            "annual_price_usd": 115,
            "billing_unit": "flat_workspace",
            "included_usage_limit": 400000,
            "usage_metric_label": "events/mo"
          },
          {
            "name": "Enterprise",
            "monthly_price_usd": null,
            "billing_unit": "custom_sales",
            "contact_sales_only": true
          }
        ]
      },
      "include_compact_snapshot": true
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/saas-pricing-diff` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [SaaS Flat-to-Seat Pricing Shift & Quota Shrinkflation Diff](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/saas-flat-to-seat-pricing-shift-quota-shrinkflation-diff) (`unitcostlab-ecommerce-intel-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Market, Pricing & Business Identity

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](#entity-domain-consistency) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](#shopify-catalog-diff) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](#local-hours-holiday-check) (`3 cr` / `$0.03`)

<a id="job-board-verify"></a>

## #14 Job Listing Official ATS & Remote Geo-Limit Verifier

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/job-board-verify) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/job-board-verify.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fjob-board-verify/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/job-board-verify`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/job-board-verify` (`verify_job_board_listing`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/job-board-verify` (check current listing)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, Identity & Public Alerts · **Domain:** Recruiting Verification & Remote Eligibility  
> **Target Audience:** Job aggregators, career agents, recruiting ops & market researchers  
> **Latency Target:** <25ms offline / <4s live Greenhouse/Lever/Ashby · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately.

**Tags:** `job-verification` `ghost-jobs` `job-scam-check` `ats` `greenhouse` `lever` `ashby` `smartrecruiters` `careers-page` `remote-work` `remote-eligibility` `recruiting`

### Supported Scenarios (5 Built-In Presets)

- **Verify Third-Party Job Listing & Hidden Remote State Limits ($0.06)** — Cross-check a Worldwide Remote board claim against official ATS posting data restricting to CA/WA/NY with US work authorization.
- **Ghost-Job Official Board Absence Check Against Complete Snapshot** — Detect a stale or unconfirmed listing missing from a complete official open-roles board and surface closest open roles.
- **Match an official vacancy among identically named roles** — Use the exact requisition ID when two offices advertise the same role.
- **Check remote job state and time zone limits** — Compare a worldwide remote claim against the official US work states and required overlap.
- **Compare ATS locations across a verified board migration** — Reconcile confirmed reposts by ID before counting new postings and office moves. Partial boards withhold net counts.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `greenhouse` | object ({ board_json, detail_json, captured_at, as_of_at }) | No | — | Greenhouse jobs and optional detail. Deadline from exposed metadata, valid_through, application_deadline or same-capture official_page_html JobPosting. |
| `placement` | object ({ starts_at, ends_at, regions, budget_cents }) | No | — | Greenhouse [start,end) targeting. Equal budget per region and time. Use snapshots or ats_provider=greenhouse with board token and public job ID for live checks. |
| `company_name` | string | No | minLen: `1`, maxLen: `160` | Employer. May be omitted for live Greenhouse placement. |
| `claimed_title` | string | No | minLen: `1`, maxLen: `200` | Listing title. May be omitted for live Greenhouse placement. |
| `claimed_location` | string | No | maxLen: `200` | Location text shown on the third-party listing. |
| `claimed_remote_scope` | enum (`unknown`, `onsite`, `hybrid`, `remote_country`, `remote_worldwide`) | No | default: `"unknown"` | Remote eligibility claimed by the listing/board. |
| `claimed_apply_url` | string | No | maxLen: `600`, format: `uri` | Third-party or claimed application URL to cross-check against the official ATS posting link. |
| `claimed_job_id` | string | No | minLen: `1`, maxLen: `120` | Official posting ID. A different ID cannot be rescued by a similar title. |
| `applicant_country` | string | No | — | Two-letter country of intended work, e.g. US or GB. No name or address. |
| `applicant_us_state` | string | No | — | Two-letter US work state. Implies US when applicant_country is absent. |
| `as_of_date` | string | No | — | UTC assessment date for offline evidence only. Same-day timestamp deadlines need an exact time. |
| `listing_excerpt` | string | No | maxLen: `12000` | Optional listing description excerpt from job board. |
| `ats_provider` | enum (`auto`, `greenhouse`, `lever`, `ashby`, `smartrecruiters`, `careers_page`) | No | default: `"auto"` | Official ATS source type for live verification: greenhouse, lever, ashby, smartrecruiters, careers_page, or auto. |
| `ats_board_token` | string | No | — | Official public ATS slug/token (e.g., Greenhouse/Lever/Ashby/SmartRecruiters board token). |
| `company_careers_url` | string | No | maxLen: `500`, format: `uri` | Public company careers or official job posting URL (SSRF-guarded; parses JobPosting JSON-LD). |
| `official_jobs_snapshot` | array<object ({ job_id, title, location, apply_url, department, ... })> | No | maxItems: `100` | Optional offline snapshot of official company open roles (runs deterministically with zero network I/O). |
| `previous_board` | object ({ same_employer_and_scope, complete, jobs, reissued }) | No | — | Compare two official snapshots by posting ID and report observed changes in location, not hiring counts. |
| `official_page_html` | string | No | minLen: `20`, maxLen: `120000` | Optional offline HTML of an official company careers/job page. |
| `official_board_complete` | boolean | No | default: `false` | Set true only for a complete official_jobs_snapshot, including a confirmed empty board. A single HTML page never proves absence. |
| `include_live_lookup` | boolean | No | default: `true` | Allow live public ATS / careers page fetch when ats_board_token or company_careers_url is supplied. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/job-board-verify" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "as_of_date": "2026-12-19",
  "company_name": "Northstar Data Systems",
  "claimed_title": "Senior Backend Engineer",
  "claimed_job_id": "gh-78412",
  "applicant_us_state": "CO",
  "claimed_location": "Remote (Worldwide)",
  "claimed_remote_scope": "remote_worldwide",
  "official_board_complete": true,
  "official_jobs_snapshot": [
    {
      "job_id": "gh-78412",
      "title": "Senior Backend Engineer",
      "location": "Remote - US Only (CA, WA, NY)",
      "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78412",
      "description_text": "This role is remote within the United States only (eligible states: CA, WA, NY; excluding CO). Candidates must hold active US work authorization and overlap EST/PST core hours.",
      "updated_at": "2026-12-15"
    },
    {
      "job_id": "gh-78490",
      "title": "Product Designer",
      "location": "Hybrid - Austin, TX (3 days/week)",
      "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78490",
      "updated_at": "2026-12-12"
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/job-board-verify` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/job-board-verify` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `verify_job_board_listing`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "verify_job_board_listing",
    "arguments": {
      "as_of_date": "2026-12-19",
      "company_name": "Northstar Data Systems",
      "claimed_title": "Senior Backend Engineer",
      "claimed_job_id": "gh-78412",
      "applicant_us_state": "CO",
      "claimed_location": "Remote (Worldwide)",
      "claimed_remote_scope": "remote_worldwide",
      "official_board_complete": true,
      "official_jobs_snapshot": [
        {
          "job_id": "gh-78412",
          "title": "Senior Backend Engineer",
          "location": "Remote - US Only (CA, WA, NY)",
          "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78412",
          "description_text": "This role is remote within the United States only (eligible states: CA, WA, NY; excluding CO). Candidates must hold active US work authorization and overlap EST/PST core hours.",
          "updated_at": "2026-12-15"
        },
        {
          "job_id": "gh-78490",
          "title": "Product Designer",
          "location": "Hybrid - Austin, TX (3 days/week)",
          "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78490",
          "updated_at": "2026-12-12"
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/job-board-verify` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Third-Party Job Listing & Hidden Remote State Limits Audit](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/third-party-job-listing-hidden-remote-state-limits-audit) (`unitcostlab-compliance-legal-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Compliance, Identity & Public Alerts

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](#us-compliance-guard) (`12 cr` / `$0.12`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](#eu-global-entity-kyb-graph) (`8 cr` / `$0.08`)
- [#38 Venue weather alert overlap](#outdoor-event-weather-guard) (`4 cr` / `$0.04`)

<a id="citation-freshness-check"></a>

## #17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/citation-freshness-check) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/citation-freshness-check.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcitation-freshness-check/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/citation-freshness-check`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/citation-freshness-check` (`check_citation_freshness`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/citation-freshness-check` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** RAG Knowledge Ops & Fact Verification  
> **Target Audience:** AI research agents, RAG knowledge-base maintainers, editorial & compliance teams  
> **Latency Target:** <25ms offline / <5s bounded parallel live fetch · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures. Supply 1–10 URL or snapshot citations with optional quotes or figures. Returns broken links, paywalls, redirects and quote changes in repair order. $0.05/call ($0 on errors). Checks text presence. Cannot determine factual accuracy.

**Tags:** `citations` `citation-verification` `rag` `knowledge-base` `link-rot` `broken-links` `quote-verification` `hallucination-check` `ai-grounding` `fact-checking` `content-freshness`

### Supported Scenarios (3 Built-In Presets)

- **Batch RAG Citation Link-Rot, Quote & Number Drift Verifier ($0.05)** — Verify fresh quotes, detect deprecated pricing figures ($29 -> $49), and isolate HTTP 404 dead citations in one call.
- **Detect Paywalled & Cross-Domain Redirected Source Citations** — Flag off-domain redirects and paywall/access blocks before an AI summary or compliance document relies on stale citations.
- **Locate stale numeric claims in a knowledge base** — Distinguish an actual price change from formatting and an upstream timeout. Return the affected sentence locator.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `print_order` | object ({ draft_sha256, captured_at, lock_at, cancel_before, proof_lead_minutes, ... }) | No | — | Auto-release print order. Exact UTF-8 Markdown SHA-256, inclusive proof completion at lock, exclusive cancellation deadline. Flat setup plus units, one currency. No action is sent. |
| `draft_markdown` | string | No | minLen: `1`, maxLen: `24000` | Excerpt with one literal [quoted claim](https://source#section) per supplied URL. Only URLs listed in citations are checked. |
| `as_of` | string | No | format: `date-time` | Fixed editorial cutoff for replay. Omit for server time after live checks. Undated, future and expired snapshots are held. |
| `max_age_hours` | integer | No | min: `1`, max: `720` | Maximum page age at cutoff. Defaults to 24 hours. |
| `include_doi_checks` | boolean | No | default: `false` | Opt in to two public registry queries per batch. Only DOIs are sent to Crossref and Europe PMC. Requires include_live_fetch=true. |
| `include_live_fetch` | boolean | No | default: `true` | Fetch live public URLs (SSRF-guarded, bounded parallel) for items lacking offline current_html/current_text/current_http_status. |
| `citations` | array<object ({ captured_at, sentence_ref, id, url, doi, ... })> | **Yes** | minItems: `1`, maxItems: `10` | Array of 1–10 citation objects (url or offline snapshot, optional expected_quote, expected_figures, or doi). |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/citation-freshness-check" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "include_live_fetch": false,
  "citations": [
    {
      "id": "cit-cpsc-rule",
      "url": "https://docs.example.org/cpsc-efiling-2026",
      "claimed_title": "CPSC eFiling 2026 Timeline",
      "expected_quote": "mandatory eFiling starts July 8, 2026",
      "expected_numbers": [
        "2026",
        "July 8"
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"
    },
    {
      "id": "cit-vendor-price",
      "url": "https://vendor.example.com/pricing",
      "claimed_title": "Starter Plan Pricing",
      "expected_quote": "Starter plan is $29 per month",
      "expected_numbers": [
        "$29"
      ],
      "expected_figures": [
        {
          "context": "Starter plan",
          "value": "$29"
        }
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"
    },
    {
      "id": "cit-old-spec",
      "url": "https://spec.example.net/v1-archive",
      "claimed_title": "v1 Specification",
      "current_http_status": 404
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/citation-freshness-check` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/citation-freshness-check` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `check_citation_freshness`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_citation_freshness",
    "arguments": {
      "include_live_fetch": false,
      "citations": [
        {
          "id": "cit-cpsc-rule",
          "url": "https://docs.example.org/cpsc-efiling-2026",
          "claimed_title": "CPSC eFiling 2026 Timeline",
          "expected_quote": "mandatory eFiling starts July 8, 2026",
          "expected_numbers": [
            "2026",
            "July 8"
          ],
          "current_http_status": 200,
          "current_html": "<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"
        },
        {
          "id": "cit-vendor-price",
          "url": "https://vendor.example.com/pricing",
          "claimed_title": "Starter Plan Pricing",
          "expected_quote": "Starter plan is $29 per month",
          "expected_numbers": [
            "$29"
          ],
          "expected_figures": [
            {
              "context": "Starter plan",
              "value": "$29"
            }
          ],
          "current_http_status": 200,
          "current_html": "<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"
        },
        {
          "id": "cit-old-spec",
          "url": "https://spec.example.net/v1-archive",
          "claimed_title": "v1 Specification",
          "current_http_status": 404
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/citation-freshness-check` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Batch RAG Citation Link-Rot, Quote & Number Drift Verifier](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/batch-rag-citation-link-rot-quote-number-drift-verifier) (`unitcostlab-devops-software-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Software, Mobile & Research

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](#oss-package-health-audit) (`4 cr` / `$0.04`)
- [#23 Academic DOI Retraction & Study Lineage Audit](#academic-citation-integrity) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](#app-market-review-triage) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](#ai-site-readiness-audit) (`5 cr` / `$0.05`)

<a id="local-hours-holiday-check"></a>

## #18 Local Business Hours vs. Map Conflict & Holiday Risk Checker

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/local-hours-holiday-check) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/local-hours-holiday-check.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Flocal-hours-holiday-check/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/local-hours-holiday-check` (`check_local_hours_holiday`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/local-hours-holiday-check` (check current listing)  
> **Price:** `3 credits` (`$0.03` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Business Identity · **Domain:** Local Business Operations & Travel Verification  
> **Target Audience:** Local directory QA teams, field logistics dispatchers & travel/concierge agents  
> **Latency Target:** <15ms offline / <3s live venue or official holiday calendar · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed.

**Tags:** `local-business` `store-hours` `opening-hours` `holidays` `public-holidays` `google-maps` `local-seo` `json-ld` `field-dispatch` `operations` `travel-agents`

### Supported Scenarios (7 Built-In Presets)

- **Official Store Hours vs. Map Listing & US Holiday Risk Check ($0.03)** — Catch Friday/Sunday hours conflicts between official website and map listing, plus unconfirmed Christmas Day holiday risk.
- **Extract LocalBusiness JSON-LD Hours & Check Regular Weekday** — Parse OpeningHoursSpecification JSON-LD directly from official HTML and verify consistency against map hours.
- **Generate branch-level map hours review tickets** — Compare storefront and directory windows per location, keeping an overnight venue separate from a closed shop.
- **Check two branch announcements for a public holiday** — Compare a dated closure and a confirmed opening against the map. A holiday alone cannot establish closure.
- **Separate this year’s holiday exception from last year’s** — Match the target branch and exact calendar date before overriding a weekly schedule.
- **Check a cross-year warehouse cutoff in local time** — Compare an offset-aware ready time with the contracted Tokyo cutoff during the New Year holiday.
- **Check NWS warnings against the dispatch window** — Report overlapping warehouse alerts separately from confirmed carrier suspensions.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `branch_id` | string | No | minLen: `1`, maxLen: `120` | Exact branchCode, identifier or @id in the official JSON-LD. |
| `appointment` | object ({ confirmation, service_id, as_of, official_captured_at, travel_minutes, ... }) | No | — | Check fixed service slots against branch-specific dated JSON-LD. At as_of, page age ≤24h and availability age ≤15min. No booking is made. |
| `branches` | array<object ({ branch_id, official_hours, map_hours, notices })> | No | minItems: `1`, maxItems: `8` | Additional branch records for the same local target date. Include only branch-specific official exceptions. |
| `dispatch` | object ({ ready_at, cutoff_local, carrier_status, nws_alerts }) | No | — | Carrier contract and weather observations for this warehouse and dispatch date. Requires time_zone. |
| `business_name` | string | **Yes** | minLen: `1`, maxLen: `160` | Store, clinic, or venue name. |
| `country_code` | string | No | default: `"US"` | Two-letter ISO country code for built-in public holiday calendars (e.g., CN, GB, US). |
| `target_date` | string | **Yes** | — | Visit date at the venue, YYYY-MM-DD. |
| `target_time` | string | No | — | Local arrival time HH:mm at the venue. Opening is inclusive, closing exclusive. |
| `time_zone` | string | No | minLen: `1`, maxLen: `64` | Venue IANA zone for daylight-saving checks. Omit for local wall-clock comparisons only. |
| `visit_minutes` | integer | No | min: `1`, max: `1440` | Minimum continuous minutes needed from target_time. Breaks do not count. |
| `subdivision_code` | string | No | — | ISO 3166-2 region. Use GB-ENG, GB-WLS, GB-SCT or GB-NIR for UK bank holidays. US OPM covers federal dates only. |
| `official_special_hours` | string | No | minLen: `1`, maxLen: `96` | Published exception for target_date only, e.g. closed or 10:00-12:00,14:00-16:00. Overrides regular hours. |
| `official_hours` | object ({ mon, tue, wed, thu, fri, ... }) | No | — | Weekly hours from the official source. Use closed, 24h, split or overnight ranges such as 09:00-12:00,13:00-18:00 or 20:00-02:00. Omit unknown days. |
| `map_hours` | object ({ mon, tue, wed, thu, fri, ... }) | No | — | Weekly hours listed on Google Maps / Apple Maps / third-party directory. |
| `official_page_html` | string | No | minLen: `20`, maxLen: `120000` | Optional offline official website HTML containing OpeningHoursSpecification JSON-LD. |
| `official_url` | string | No | maxLen: `500`, format: `uri` | Optional public official website URL (SSRF-guarded live JSON-LD extraction when official_hours omitted). |
| `holiday_override_status` | enum (`none`, `confirmed_open_regular`, `confirmed_open_special`, `confirmed_closed`) | No | default: `"none"` | Set only if the merchant published an explicit holiday hours notice for target_date. |
| `known_holidays` | array<object ({ date, name })> | No | maxItems: `40` | Optional caller-provided holiday dates to check deterministically offline. |
| `use_live_holiday_api` | boolean | No | default: `false` | Check the official CN 2026/2027, UK or US federal calendar. Other countries need a sponsored Nager.Date adapter. A supplied nonempty known_holidays list takes priority. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/local-hours-holiday-check" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "business_name": "Harbor Hardware & Supply",
  "country_code": "US",
  "target_date": "2026-12-25",
  "target_time": "17:45",
  "visit_minutes": 30,
  "time_zone": "America/New_York",
  "official_hours": {
    "mon": "08:00-18:00",
    "tue": "08:00-18:00",
    "wed": "08:00-18:00",
    "thu": "08:00-18:00",
    "fri": "08:00-18:00",
    "sat": "09:00-16:00",
    "sun": "closed"
  },
  "map_hours": {
    "mon": "08:00-18:00",
    "tue": "08:00-18:00",
    "wed": "08:00-18:00",
    "thu": "08:00-18:00",
    "fri": "08:00-21:00",
    "sat": "09:00-16:00",
    "sun": "10:00-14:00"
  },
  "use_live_holiday_api": false
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/local-hours-holiday-check` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/local-hours-holiday-check` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `check_local_hours_holiday`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_local_hours_holiday",
    "arguments": {
      "business_name": "Harbor Hardware & Supply",
      "country_code": "US",
      "target_date": "2026-12-25",
      "target_time": "17:45",
      "visit_minutes": 30,
      "time_zone": "America/New_York",
      "official_hours": {
        "mon": "08:00-18:00",
        "tue": "08:00-18:00",
        "wed": "08:00-18:00",
        "thu": "08:00-18:00",
        "fri": "08:00-18:00",
        "sat": "09:00-16:00",
        "sun": "closed"
      },
      "map_hours": {
        "mon": "08:00-18:00",
        "tue": "08:00-18:00",
        "wed": "08:00-18:00",
        "thu": "08:00-18:00",
        "fri": "08:00-21:00",
        "sat": "09:00-16:00",
        "sun": "10:00-14:00"
      },
      "use_live_holiday_api": false
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/local-hours-holiday-check` request without an API key to receive an `HTTP 402` quote for **$0.03 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-ecommerce-intel-mcp](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Official Store Hours vs. Map Listing & US Holiday Risk Check](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/official-store-hours-vs-map-listing-us-holiday-risk-check) (`unitcostlab-ecommerce-intel-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `3 credits` (`$0.03`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Market, Pricing & Business Identity

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](#entity-domain-consistency) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](#shopify-catalog-diff) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](#saas-pricing-diff) (`5 cr` / `$0.05`)

<a id="academic-citation-integrity"></a>

## #23 Academic DOI Retraction & Study Lineage Audit

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/academic-citation-integrity) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/academic-citation-integrity.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Facademic-citation-integrity/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/academic-citation-integrity`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/academic-citation-integrity` (`academic_citation_integrity`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/academic-citation-integrity` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** Research integrity  
> **Target Audience:** Review authors, editors and reference managers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

**Tags:** `doi` `retraction` `NCT` `preprint` `citation`

### Supported Scenarios (4 Built-In Presets)

- **Group preprints and trial reports** — Identify linked versions without collapsing different endpoints of the same study.
- **Audit a DOI across three registries** — Escalate a retraction conflict and disregard a different DOI in the same result set.
- **Separate figure corrections from editorial concerns** — Send one figure back for an update check and flag the paper with an expression of concern for editorial review even when it also has a correction.
- **Build a retry list for unverified references** — Collapse repeated DOI spellings. Queue the reference with only an outage and a missing record for another check, keeping an unflagged reference separate.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `works` | array<object ({ doi, version_of, trial_id, endpoint })> \| object ({ jats_xml, proof_at, lock_at, previous_jats_xml, previous_proof_at }) | **Yes** | — | Array of academic DOI rows or JATS XML proof excerpts to audit for retractions and lineage overlap. |
| `registry_records` | array<object ({ doi, source, signal, observed_on })> | No | default: `[]`, maxItems: `400` | Optional offline Crossref, OpenAlex, Europe PMC, or clinical-trial registry records for deterministic checks. |
| `registry_snapshot` | object ({ observed_on, crossref, openalex, europepmc }) | No | — | Replay registry response bodies captured on one UTC day. Seven-day editorial recheck window. |
| `live` | boolean | No | default: `false` | Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex and up to two linked records. A quoted JATS replacement may request one full Crossref record. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/academic-citation-integrity" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "works": [
    {
      "doi": "10.1234/preprint",
      "version_of": "10.1234/article"
    },
    {
      "doi": "10.1234/article",
      "trial_id": "NCT00000001",
      "endpoint": "primary"
    },
    {
      "doi": "10.1234/followup",
      "trial_id": "NCT00000001",
      "endpoint": "follow-up"
    }
  ],
  "registry_records": [
    {
      "doi": "10.1234/article",
      "source": "crossref",
      "signal": "NO_FLAG"
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/academic-citation-integrity` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/academic-citation-integrity` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `academic_citation_integrity`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "academic_citation_integrity",
    "arguments": {
      "works": [
        {
          "doi": "10.1234/preprint",
          "version_of": "10.1234/article"
        },
        {
          "doi": "10.1234/article",
          "trial_id": "NCT00000001",
          "endpoint": "primary"
        },
        {
          "doi": "10.1234/followup",
          "trial_id": "NCT00000001",
          "endpoint": "follow-up"
        }
      ],
      "registry_records": [
        {
          "doi": "10.1234/article",
          "source": "crossref",
          "signal": "NO_FLAG"
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/academic-citation-integrity` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Group preprints and trial reports](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/group-preprints-and-trial-reports) (`unitcostlab-devops-software-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Software, Mobile & Research

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](#oss-package-health-audit) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](#citation-freshness-check) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](#app-market-review-triage) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](#ai-site-readiness-audit) (`5 cr` / `$0.05`)

<a id="eu-global-entity-kyb-graph"></a>

## #25 LEI, EU VAT & Corporate Lineage Screening

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Feu-global-entity-kyb-graph/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph` (`eu_global_entity_kyb_graph`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/eu-global-entity-kyb-graph` (check current listing)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, Identity & Public Alerts · **Domain:** Business identity and compliance  
> **Target Audience:** Supplier onboarding and accounts payable teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment.

**Tags:** `kyb` `gleif` `vies` `vat` `sanctions` `invoice`

### Supported Scenarios (6 Built-In Presets)

- **Screen former names and a direct parent** — Trace names linked to an exact LEI through the local DHS and OFAC lists.
- **Screen a European vendor** — Compare LEI, VAT, sender domain and supplied RDAP evidence in one packet.
- **Check an EU invoice with a hidden trader name** — Separate tax number validity from a missing public company name.
- **Verify a UK company rename** — Trace an old invoice name through dated filings under the same registration number.
- **Pause a vendor merge when two LEIs share a name** — Check whether an exact company name identifies a single entity. Request the supplier LEI before linking either registry record.
- **Reconcile an invoice when VAT and LEI names disagree** — Check a supplier whose name matches its LEI but whose valid VAT record names a different trader. Flag the invoice for reconciliation.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `invoice_xml` | string | No | minLen: `1`, maxLen: `65536` | Redacted UBL 2 Invoice header for identity only. Remove accounts, people, contacts and attachments. Use LEI schemeID 0199. Non-380 documents or nonpositive PayableAmount are held. |
| `registry_packet` | string | No | minLen: `2`, maxLen: `98304` | JSON text {observed_on: YYYY-MM-DD, gleif?, direct_parent?, vies?}. Use raw LEI, /direct-parent and VIES bodies. Bind the parent via GLEIF direct-parent data.id. |
| `payee_name` | string | No | minLen: `2`, maxLen: `200` | Legal name of the corporate payee or invoice issuer. |
| `lei` | string | No | — | 20-character ISO 17442 Legal Entity Identifier (GLEIF LEI) for entity and parent lookup. |
| `vat_id` | string | No | — | EU VAT registration number with country prefix (e.g., DE123456789) for VIES validation. |
| `uk_company_number` | string | No | — | 8-character UK Companies House registration number. |
| `expected_parent_lei` | string | No | — | Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI. |
| `website_domain` | string | No | minLen: `3`, maxLen: `253` | Official corporate domain name for RDAP age and identity consistency check. |
| `contact_email` | string | No | maxLen: `160`, format: `email` | Billing or contact email address associated with the invoice. |
| `gleif_records` | array<object ({ lei, legal_name, status, registration_status, former_names, ... })> | No | default: `[]`, maxItems: `15` | Optional offline GLEIF LEI/parent relationship records for deterministic evaluation. |
| `vies_record` | object ({ as_of, vat_id, valid, name }) | No | — | Optional offline EU VIES VAT validation response snapshot. |
| `companies_house_record` | object ({ company_number, current_name, as_of, previous_names }) | No | — | Optional offline UK Companies House company profile snapshot. |
| `rdap_record` | object ({ domain, registration_date, as_of }) | No | — | Optional offline RDAP domain registration snapshot. |
| `live` | boolean | No | default: `false` | Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup. |
| `companies_house_profile` | object ({ observed_on, profile }) | No | — | Companies House company profile response with the UTC observation day. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "payee_name": "Harbor Paper GmbH",
  "lei": "5493001KJTIIGC8Y1R12",
  "gleif_records": [
    {
      "lei": "5493001KJTIIGC8Y1R12",
      "legal_name": "Harbor Paper GmbH",
      "status": "ACTIVE",
      "registration_status": "ISSUED",
      "former_names": [
        "Harbor Stationery GmbH"
      ],
      "parent": {
        "lei": "549300PARENT00000001",
        "legal_name": "Harbor Office Group AG"
      }
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/eu-global-entity-kyb-graph` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `eu_global_entity_kyb_graph`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "eu_global_entity_kyb_graph",
    "arguments": {
      "payee_name": "Harbor Paper GmbH",
      "lei": "5493001KJTIIGC8Y1R12",
      "gleif_records": [
        {
          "lei": "5493001KJTIIGC8Y1R12",
          "legal_name": "Harbor Paper GmbH",
          "status": "ACTIVE",
          "registration_status": "ISSUED",
          "former_names": [
            "Harbor Stationery GmbH"
          ],
          "parent": {
            "lei": "549300PARENT00000001",
            "legal_name": "Harbor Office Group AG"
          }
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Screen former names and a direct parent](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/screen-former-names-and-a-direct-parent) (`unitcostlab-compliance-legal-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Compliance, Identity & Public Alerts

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](#us-compliance-guard) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](#job-board-verify) (`6 cr` / `$0.06`)
- [#38 Venue weather alert overlap](#outdoor-event-weather-guard) (`4 cr` / `$0.04`)

<a id="app-market-review-triage"></a>

## #26 App release review triage by region and platform

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/app-market-review-triage) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/app-market-review-triage.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fapp-market-review-triage/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/app-market-review-triage`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/app-market-review-triage` (`app_market_review_triage`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/app-market-review-triage` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** Mobile releases  
> **Target Audience:** Mobile QA and app store teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry.

**Tags:** `app-store` `android` `reviews`

### Supported Scenarios (6 Built-In Presets)

- **Prioritize a same-version regional regression** — Compare US and Japan reviews on one iOS build.
- **Compare feature parity across mobile releases** — Use the release manifest to align different iOS and Android version numbers.
- **Check store keywords against negative reviews** — Find unresolved sync complaints in current US reviews.
- **Locate Android review pain by device** — Exclude resolved export issues before listing device classes.
- **Hold a feature comparison during a staged rollout** — Both stores show version 5.0. Check the release IDs before reporting a missing navigation feature or ranking platforms by low ratings.
- **Check sample size before prioritizing a regional crash** — Retain actionable crash reports but check whether the smaller region still has enough current reviews to justify a regional comparison.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `app_id` | string | **Yes** | minLen: `1`, maxLen: `128` | App Store numeric/bundle ID or Google Play package name being triaged. |
| `stores` | array<object ({ platform, country, version, release_id, features, ... })> | No | default: `[]`, maxItems: `2` | Array of store review batches grouped by platform (ios/android), country/region, and app version. |
| `min_reviews` | integer | No | default: `15`, min: `5`, max: `250` | Minimum review volume per version/region bucket before triggering a triage alert. |
| `review_feed` | enum (`apple`, `monid`) | No | — | For live_ios_reviews only. Apple RSS by default. Explicit monid uses the configured connector for reviews and Apple Lookup for versions. No silent fallback. |
| `live_ios_reviews` | array<string> | No | minItems: `1`, maxItems: `2` | Fetch Apple Lookup and the newest RSS page for one or two ISO country codes such as ["US"]. Numeric app_id. Omit stores, rollout and verify_ios_versions. |
| `rollout` | object ({ captured_at, territories, max_excess_bps, advance, versions, ... }) | No | — | Instead of stores, check two territories on one iOS release. Use exports and window end within 24h. |
| `keywords` | array<string> | No | default: `[]`, maxItems: `25` | Optional complaint terms such as crash or login. Live mode accepts up to five terms of 40 characters each. |
| `verify_ios_versions` | boolean | No | default: `false` | Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/app-market-review-triage" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "app_id": "design-notes",
  "stores": [
    {
      "platform": "ios",
      "country": "US",
      "version": "3.2",
      "reviews": [
        {
          "id": "us-0",
          "version": "3.2",
          "rating": 5,
          "body": "Works"
        }
      ]
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/app-market-review-triage` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/app-market-review-triage` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `app_market_review_triage`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "app_market_review_triage",
    "arguments": {
      "app_id": "design-notes",
      "stores": [
        {
          "platform": "ios",
          "country": "US",
          "version": "3.2",
          "reviews": [
            {
              "id": "us-0",
              "version": "3.2",
              "rating": 5,
              "body": "Works"
            }
          ]
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/app-market-review-triage` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Prioritize a same-version regional regression](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/prioritize-a-same-version-regional-regression) (`unitcostlab-devops-software-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Software, Mobile & Research

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](#oss-package-health-audit) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](#citation-freshness-check) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](#academic-citation-integrity) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](#ai-site-readiness-audit) (`5 cr` / `$0.05`)

<a id="ai-site-readiness-audit"></a>

## #32 AI crawler and structured data readiness

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/ai-site-readiness-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fai-site-readiness-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/ai-site-readiness-audit` (`ai_site_readiness_audit`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/ai-site-readiness-audit` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** Public website publishing  
> **Target Audience:** Web publishers and SEO teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee.

**Tags:** `robots` `llms.txt` `json-ld` `rdap`

### Supported Scenarios (3 Built-In Presets)

- **Audit public files for AI crawler access** — Distinguish explicit root blocks, missing files and unreadable content.
- **Retry an incomplete robots file before changing crawler rules** — A partial file ends with a wildcard block. Collect the complete rules before deciding whether either bot needs an exception.
- **Check sitemap redirects and lost structured data after a store move** — Inspect the redirected sitemap and a homepage template missing its schema type while the search crawler has no observed root block.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `domain` | string | **Yes** | maxLen: `253` | Public HTTPS domain or host to audit (e.g., docs.example.com). |
| `live` | boolean | No | default: `false` | Set true to perform live public HTTP/DNS checks; false evaluates supplied offline snapshots only. |
| `snapshot` | object ({ dns_public, rdap, robots, llms, home, ... }) | No | — | Caller-supplied offline snapshot object to audit deterministically without live network requests. |
| `publish` | object ({ bot, path, keep_blocked, require_rendered, commitment }) | No | — | One public HTTPS path. Check the access bot and any bots that must remain excluded at every hop. Attach same-host responses in snapshot.pages. |
| `bots` | array<string> | No | default: `["GPTBot","OAI-SearchBot","Google-Extended"]`, minItems: `1`, maxItems: `10` | Optional list of AI crawler user-agents to evaluate against robots.txt (e.g., GPTBot, ClaudeBot, PerplexityBot). |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/ai-site-readiness-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "domain": "example.com",
  "snapshot": {
    "dns_public": true,
    "rdap": "OK",
    "robots": {
      "status": 200,
      "body": "User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"
    },
    "llms": {
      "status": 200,
      "body": "# Example\n## Docs\n- [Help](https://example.com/help)"
    },
    "home": {
      "status": 200,
      "body": "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"
    },
    "sitemap": {
      "status": 404,
      "body": ""
    }
  }
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/ai-site-readiness-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/ai-site-readiness-audit` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `ai_site_readiness_audit`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "ai_site_readiness_audit",
    "arguments": {
      "domain": "example.com",
      "snapshot": {
        "dns_public": true,
        "rdap": "OK",
        "robots": {
          "status": 200,
          "body": "User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"
        },
        "llms": {
          "status": 200,
          "body": "# Example\n## Docs\n- [Help](https://example.com/help)"
        },
        "home": {
          "status": 200,
          "body": "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"
        },
        "sitemap": {
          "status": 404,
          "body": ""
        }
      }
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Audit public files for AI crawler access](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/audit-public-files-for-ai-crawler-access) (`unitcostlab-devops-software-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Software, Mobile & Research

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](#oss-package-health-audit) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](#citation-freshness-check) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](#academic-citation-integrity) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](#app-market-review-triage) (`5 cr` / `$0.05`)

<a id="outdoor-event-weather-guard"></a>

## #38 Venue weather alert overlap

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/outdoor-event-weather-guard) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Foutdoor-event-weather-guard/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard` (`outdoor_event_weather_guard`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/outdoor-event-weather-guard` (check current listing)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, Identity & Public Alerts · **Domain:** Outdoor event planning  
> **Target Audience:** US event operators and venue coordinators  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

### Overview

Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). Active alerts only. Never use as safety clearance.

**Tags:** `weather` `nws` `events`

### Supported Scenarios (3 Built-In Presets)

- **Review severe weather near a venue** — Check actual location and event period across UTC midnight.
- **Review a heat advisory using the venue zone code** — Route the active zone advisory to the market organizer. Exclude a severe warning that expires exactly as the market opens.
- **Resolve missing venue coverage before starting a race** — Obtain the zone for the start line when a storm warning overlaps the race time but has no polygon for a point check.

### Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `venue` | array<any> | **Yes** | minItems: `2`, maxItems: `2` | [longitude, latitude] |
| `country` | string | **Yes** | — | Two-letter ISO country code for jurisdictional rules or weather feeds (e.g., US). |
| `ugc` | array<string> | No | default: `[]`, maxItems: `15` | Array of US National Weather Service UGC county/zone codes (e.g., TXC453, TXZ192) covering the venue. |
| `starts` | string | **Yes** | maxLen: `48`, format: `date-time` | Event start timestamp in ISO-8601 format (with offset or evaluated under time_zone). |
| `ends` | string | **Yes** | maxLen: `48`, format: `date-time` | Event end timestamp in ISO-8601 format. |
| `observed_at` | string | No | maxLen: `48`, format: `date-time` | ISO-8601 timestamp when the observation or alert snapshot was captured. |
| `time_zone` | string | **Yes** | minLen: `1`, maxLen: `128` | IANA time zone identifier for local schedule and DST evaluation (e.g., America/Chicago). |
| `operations` | object ({ ingress_minutes, clearance_minutes, egress_minutes, post_alert_minutes, site_closes }) | No | — | Venue plan. Public start minus ingress through end plus egress must avoid every alert including clearance lead and post-alert hold. site_closes is the last departure deadline. |
| `nws_alerts` | array<object ({ id, event, severity, onset, expires, ... })> \| object ({ request_url, response }) \| null | No | — | Optional offline US NWS active alerts GeoJSON/array snapshot for deterministic evaluation. |
| `live_nws` | boolean | No | default: `false` | Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast. |

### Usage Examples

#### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/outdoor-event-weather-guard" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "venue": [
    -97.75,
    30.25
  ],
  "time_zone": "America/Chicago",
  "country": "US",
  "starts": "2026-06-01T18:00:00-05:00",
  "ends": "2026-06-01T20:00:00-05:00",
  "observed_at": "2026-06-01T17:40:00-05:00",
  "nws_alerts": [
    {
      "id": "demo",
      "event": "Severe Thunderstorm Warning",
      "severity": "Severe",
      "onset": "2026-06-01T23:30:00Z",
      "expires": "2026-06-02T00:30:00Z",
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [
              -98,
              30
            ],
            [
              -97,
              30
            ],
            [
              -97,
              31
            ],
            [
              -98,
              31
            ],
            [
              -98,
              30
            ]
          ]
        ]
      }
    }
  ]
}'
```

#### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/outdoor-event-weather-guard` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `outdoor_event_weather_guard`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "outdoor_event_weather_guard",
    "arguments": {
      "venue": [
        -97.75,
        30.25
      ],
      "time_zone": "America/Chicago",
      "country": "US",
      "starts": "2026-06-01T18:00:00-05:00",
      "ends": "2026-06-01T20:00:00-05:00",
      "observed_at": "2026-06-01T17:40:00-05:00",
      "nws_alerts": [
        {
          "id": "demo",
          "event": "Severe Thunderstorm Warning",
          "severity": "Severe",
          "onset": "2026-06-01T23:30:00Z",
          "expires": "2026-06-02T00:30:00Z",
          "geometry": {
            "type": "Polygon",
            "coordinates": [
              [
                [
                  -98,
                  30
                ],
                [
                  -97,
                  30
                ],
                [
                  -97,
                  31
                ],
                [
                  -98,
                  31
                ],
                [
                  -98,
                  30
                ]
              ]
            ]
          }
        }
      ]
    }
  }
}
```

#### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

#### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Review severe weather near a venue](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/review-severe-weather-near-a-venue) (`unitcostlab-compliance-legal-mcp`)

### Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

### Related Tools in Compliance, Identity & Public Alerts

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](#us-compliance-guard) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](#job-board-verify) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](#eu-global-entity-kyb-graph) (`8 cr` / `$0.08`)

<a id="geo-vs-seo-visibility-monitor"></a>

## Async Monitor #1: AI citations vs organic search visibility

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `geo-vs-seo-visibility-monitor`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 25 credits ($0.25) per successful run. **Snapshot mode** 12 credits ($0.12) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** SEO agencies, editors and brand growth teams  

### Overview

Find a current top-ten page repeatedly skipped in favor of another source, or a cited page worth studying across low-backlink days. Supply authorized snapshots only.

### Scheduled recipe · [R04 Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe](../recipes/geo-ai-search-visibility.md)

Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access).

Does not guess citations; $0 HTTP 503 if all probes fail.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "geo-vs-seo-visibility-monitor",
  "source": "recipe",
  "input": {
    "brand_domain": "linear.app",
    "queries": [
      "best issue tracker for software teams",
      "jira alternatives for startups"
    ],
    "brand_aliases": [
      "Linear"
    ],
    "country": "US",
    "check_site_crawler_access": true
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 25,
  "max_credits": 75
}
```

Successful runs cost 25 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (2 Built-In Presets)

- **B001** — Which high-ranking page repeatedly appears only in background links?
- **B073** — Which pages earn visible citations despite few measured backlinks?

### Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `site_domain` | string | **Yes** | maxLen: `253` | Tracked domain including its subdomains. |
| `low_backlink_max` | integer | No | — | Inclusive threshold for highlighting citations, set by the caller. |
| `edit` | object ({ page, query_id, model, market, source_id, ... }) | No | — | Check one proposed edit or a deployed canary before expanding it. |
| `samples` | array<object ({ observed_at, query_id, model, market, available_at, ... }) \| object ({ observed_at, query_id, model, market, coverage_complete, ... }) \| object ({ observed_at, query_id, market, coverage_complete, ranking, ... })> | **Yes** | minItems: `1`, maxItems: `64` | — |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `12 credits` (`$0.12`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "geo-vs-seo-visibility-monitor",
  "input": {
    "site_domain": "guide.example",
    "samples": [
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T12:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-02T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "daypack",
        "observed_at": "2026-06-02T10:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://guide.example/bags"
        ],
        "background_links": []
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "geo-vs-seo-visibility-monitor",
  "input": {
    "site_domain": "guide.example",
    "samples": [
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T12:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-02T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "daypack",
        "observed_at": "2026-06-02T10:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://guide.example/bags"
        ],
        "background_links": []
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 120
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `12 credits` (`$0.12`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](#competitor-ad-angle-tracker) (`8 cr` / `$0.08`)
- [SaaS switch triggers](#saas-churn-trigger-digest) (`8 cr` / `$0.08`)
- [Public disclosure timeline](#patent-prior-art-timeline) (`12 cr` / `$0.12`)

<a id="funded-hiring-velocity-monitor"></a>

## Async Monitor #2: Post-funding and federal award hiring monitor

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `funded-hiring-velocity-monitor`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** Sales intelligence and government contracting teams  

### Overview

Track net openings, returning roles, regional moves and sustained additions after funding or an award. Supply authorized Greenhouse or Ashby field projections or stable scoped job IDs.

### Scheduled recipe · [R12 Hiring Velocity and SEC Form D Funding Signals](../recipes/hiring-funding-velocity.md)

Supply the company domain.

Open jobs cannot prove hires. Form D cannot prove a closed round.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "funded-hiring-velocity-monitor",
  "source": "recipe",
  "input": {
    "domain": "cloudflare.com"
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 20,
  "max_credits": 60
}
```

Successful runs cost 20 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (2 Built-In Presets)

- **B009** — Compare openings after a funding round without counting duplicates or a subsidiary
- **B010** — Check award recipient openings in the contract performance region

### Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `event` | object ({ kind, funding_id, occurred_at, occurred_on, time_zone, ... }) \| object ({ kind, contract_id, uei, occurred_at, occurred_on, ... }) \| object ({ kind, company_id, employer_domain, time_zone, usaspending }) \| object ({ kind, company_id, employer_domain, region, aviato }) | **Yes** | — | — |
| `qualification` | object ({ min_sustained_net, department, board_id, lead_order, decision_at, ... }) | No | — | Minimum sustained new roles after subtracting removed roles, before allocating sales effort. |
| `samples` | array<object ({ observed_at, company_id, employer_domain, region, uei, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `company_id`, `employer_domain`, `region`, `uei`, `complete`, `job_ids`, `board`. |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "funded-hiring-velocity-monitor",
  "input": {
    "event": {
      "company_id": "company-17",
      "employer_domain": "orbit.example",
      "region": "US-WA",
      "kind": "funding",
      "funding_id": "round-08",
      "occurred_at": "2026-05-03T09:00:00-07:00"
    },
    "samples": [
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-02T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R1",
          "R2"
        ]
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-04T18:00:00Z",
        "complete": false,
        "job_ids": []
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-05T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R2",
          "R2",
          "R3",
          "R4"
        ]
      },
      {
        "company_id": "subsidiary-1",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-06T18:00:00Z",
        "complete": true,
        "job_ids": [
          "S1"
        ]
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "funded-hiring-velocity-monitor",
  "input": {
    "event": {
      "company_id": "company-17",
      "employer_domain": "orbit.example",
      "region": "US-WA",
      "kind": "funding",
      "funding_id": "round-08",
      "occurred_at": "2026-05-03T09:00:00-07:00"
    },
    "samples": [
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-02T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R1",
          "R2"
        ]
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-04T18:00:00Z",
        "complete": false,
        "job_ids": []
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-05T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R2",
          "R2",
          "R3",
          "R4"
        ]
      },
      {
        "company_id": "subsidiary-1",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-06T18:00:00Z",
        "complete": true,
        "job_ids": [
          "S1"
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 80
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `8 credits` (`$0.08`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) (`12 cr` / `$0.12`)
- [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](#competitor-ad-angle-tracker) (`8 cr` / `$0.08`)
- [SaaS switch triggers](#saas-churn-trigger-digest) (`8 cr` / `$0.08`)
- [Public disclosure timeline](#patent-prior-art-timeline) (`12 cr` / `$0.12`)

<a id="sec-rumor-earnings-clock"></a>

## Async Monitor #3: SEC disclosure and earnings clock

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `sec-rumor-earnings-clock`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 25 credits ($0.25) per successful run. **Snapshot mode** 6 credits ($0.06) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** Financial news desks, corporate researchers and investor relations teams  

### Overview

Match SEC acceptance times by CIK, event or fiscal quarter. Flag corrections, reposts and stale alerts. Compare issuer guidance and model estimates with first eligible filings.

### Scheduled recipe · [R08 SEC Insider Trading, Filings & Sentiment Audit](../recipes/sec-insider-filings-audit.md)

Supply one ticker or SEC CIK.

No investment advice, RSU coverage or 10b5-1 classification.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "sec-rumor-earnings-clock",
  "source": "recipe",
  "input": {
    "ticker": "AAPL"
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 25,
  "max_credits": 75
}
```

Successful runs cost 25 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (3 Built-In Presets)

- **B067** — Trace a syndicated report, a formal correction and an unverified event
- **B046** — Separate a cross-midnight earnings alert from an old recap and a quarter mismatch
- **B098** — Compare a revised peer calendar with SEC acceptance dates in New York

### Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `ciks` | array<string> | **Yes** | minItems: `1`, maxItems: `32` | Issuer or peer group to monitor. |
| `time_zone` | string | **Yes** | maxLen: `64` | — |
| `freshness_hours` | integer | No | default: `24`, min: `1`, max: `168` | — |
| `decision_at` | string | No | maxLen: `40`, format: `date-time` | Editorial decision time. Omit for a historical evaluation as of the latest observation. |
| `wire_order` | object ({ budget_minor, currency, embargo_until, quote, dispatch_log }) | No | — | Nonrefundable syndication quote and the actual channel log for a single attributed filing notice. |
| `samples` | array<object ({ observed_at, coverage_complete, news, filings, calendar, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `coverage_complete`, `news`, `filings`, `calendar`, `edgar`, `articles`, `unlinked_news`. |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `6 credits` (`$0.06`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "sec-rumor-earnings-clock",
  "input": {
    "ciks": [
      "0001000001"
    ],
    "time_zone": "America/New_York",
    "samples": [
      {
        "observed_at": "2026-04-06T21:00:00Z",
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000021",
            "accepted_at": "2026-04-06T19:00:00Z"
          }
        ],
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "wire-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-06T18:00:00Z"
          },
          {
            "cik": "0001000001",
            "origin_id": "wire-2",
            "article_id": "wire-2",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-05"
            },
            "published_at": "2026-04-06T17:00:00Z"
          }
        ]
      },
      {
        "observed_at": "2026-04-08T21:00:00Z",
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "copy-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-07T12:00:00Z"
          }
        ],
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000022",
            "accepted_at": "2026-04-08T16:00:00Z",
            "corrects_accession": "0001000001-26-000021"
          }
        ]
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "sec-rumor-earnings-clock",
  "input": {
    "ciks": [
      "0001000001"
    ],
    "time_zone": "America/New_York",
    "samples": [
      {
        "observed_at": "2026-04-06T21:00:00Z",
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000021",
            "accepted_at": "2026-04-06T19:00:00Z"
          }
        ],
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "wire-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-06T18:00:00Z"
          },
          {
            "cik": "0001000001",
            "origin_id": "wire-2",
            "article_id": "wire-2",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-05"
            },
            "published_at": "2026-04-06T17:00:00Z"
          }
        ]
      },
      {
        "observed_at": "2026-04-08T21:00:00Z",
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "copy-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-07T12:00:00Z"
          }
        ],
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000022",
            "accepted_at": "2026-04-08T16:00:00Z",
            "corrects_accession": "0001000001-26-000021"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 60
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `6 credits` (`$0.06`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) (`8 cr` / `$0.08`)
- [Competitor ad angles and brand search](#competitor-ad-angle-tracker) (`8 cr` / `$0.08`)
- [SaaS switch triggers](#saas-churn-trigger-digest) (`8 cr` / `$0.08`)
- [Public disclosure timeline](#patent-prior-art-timeline) (`12 cr` / `$0.12`)

<a id="competitor-ad-angle-tracker"></a>

## Async Monitor #4: Competitor ad angles and brand search

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `competitor-ad-angle-tracker`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** Creative strategists and brand search teams  

### Overview

Compare the last two complete ad inventories by claim and distinct asset (creative, video, then ad ID). Audit linked objections or rank recurring sponsored search results after partner exclusions.

### Scheduled recipe · [R03 Competitor Live Ad Library & Landing-Page Offer Drift Recipe](../recipes/competitor-ad-and-landing-intel.md)

Supply brand_or_domain (optional country, platforms, verify_landing_pages).

Does not guess live ads; $0 HTTP 503 if all ad feeds fail.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "competitor-ad-angle-tracker",
  "source": "recipe",
  "input": {
    "brand_or_domain": "ridge.com",
    "country": "US",
    "platforms": [
      "meta",
      "google"
    ],
    "verify_landing_pages": true
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 20,
  "max_credits": 60
}
```

Successful runs cost 20 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (2 Built-In Presets)

- **B016** — Which angles changed and which comments can be linked?
- **B091** — Which non-owned domains recurred after excluding authorized partners?

### Snapshot Input Schema

#### Mode `creative`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"creative"`) | **Yes** | — | — |
| `platform` | enum (`meta`, `google`) | **Yes** | — | — |
| `advertiser_id` | string | **Yes** | — | — |
| `region` | string | **Yes** | — | — |
| `samples` | array<object ({ observed_at, scope_id, complete, truncated, ads, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `complete`, `truncated`, `ads`, `comments`, `native_account`, `unconfirmed_comment_ids`. |

#### Mode `brand_search`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"brand_search"`) | **Yes** | — | — |
| `keyword` | string | **Yes** | minLen: `1`, maxLen: `64` | — |
| `region` | string | **Yes** | — | — |
| `owned_domains` | array<string> | **Yes** | minItems: `1`, maxItems: `16` | — |
| `authorized_domains` | array<string> | No | default: `[]`, maxItems: `32` | — |
| `authorized_advertiser_ids` | array<string> | No | default: `[]`, maxItems: `32` | — |
| `samples` | array<object ({ observed_at, scope_id, complete, truncated, results })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `complete`, `truncated`, `results`. |

#### Mode `archive`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"archive"`) | **Yes** | — | — |
| `platform` | const (`"meta"`) | **Yes** | — | — |
| `advertiser_id` | string | **Yes** | — | — |
| `region` | string | **Yes** | — | — |
| `window_days` | integer | **Yes** | min: `1`, max: `30` | — |
| `pilot` | object ({ sku, region, commit_at, currency, spend_minor, ... }) | No | — | Optional single-SKU calendar-day delivery test. Check this draft before reserving spend. |
| `samples` | array<object ({ observed_at, scope_id, page_id, region, since, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `page_id`, `region`, `since`, `until`, `complete`, `total`. |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "competitor-ad-angle-tracker",
  "input": {
    "mode": "creative",
    "platform": "meta",
    "advertiser_id": "page-7",
    "region": "US",
    "samples": [
      {
        "observed_at": "2026-05-01T12:00:00Z",
        "complete": true,
        "comments": [],
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v1",
            "angles": [
              "free shipping"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-04T12:00:00Z",
        "complete": false,
        "ads": [],
        "comments": []
      },
      {
        "observed_at": "2026-05-08T12:00:00Z",
        "complete": true,
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v2",
            "angles": [
              "two-day delivery"
            ]
          },
          {
            "ad_id": "b",
            "status": "active",
            "landing_url": "https://shop.example/kit",
            "angles": [
              "bundle"
            ]
          }
        ],
        "comments": [
          {
            "comment_id": "c1",
            "video_id": "v2",
            "objection": "late arrival"
          },
          {
            "comment_id": "c2",
            "video_id": "unrelated",
            "objection": "size"
          }
        ]
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "competitor-ad-angle-tracker",
  "input": {
    "mode": "creative",
    "platform": "meta",
    "advertiser_id": "page-7",
    "region": "US",
    "samples": [
      {
        "observed_at": "2026-05-01T12:00:00Z",
        "complete": true,
        "comments": [],
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v1",
            "angles": [
              "free shipping"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-04T12:00:00Z",
        "complete": false,
        "ads": [],
        "comments": []
      },
      {
        "observed_at": "2026-05-08T12:00:00Z",
        "complete": true,
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v2",
            "angles": [
              "two-day delivery"
            ]
          },
          {
            "ad_id": "b",
            "status": "active",
            "landing_url": "https://shop.example/kit",
            "angles": [
              "bundle"
            ]
          }
        ],
        "comments": [
          {
            "comment_id": "c1",
            "video_id": "v2",
            "objection": "late arrival"
          },
          {
            "comment_id": "c2",
            "video_id": "unrelated",
            "objection": "size"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 80
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `8 credits` (`$0.08`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) (`6 cr` / `$0.06`)
- [SaaS switch triggers](#saas-churn-trigger-digest) (`8 cr` / `$0.08`)
- [Public disclosure timeline](#patent-prior-art-timeline) (`12 cr` / `$0.12`)

<a id="saas-churn-trigger-digest"></a>

## Async Monitor #5: SaaS switch triggers

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `saas-churn-trigger-digest`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 25 credits ($0.25) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** SaaS product and competitive research teams  

### Overview

Compare switches in both directions. Link reposts to original cases, separate incentives and open intent, and rank reasons supported by distinct moves. Accepts de-identified G2 and Capterra fields.

### Scheduled recipe · [R07 SaaS Renewal Leverage and Churn Risk Signals](../recipes/saas-renewal-churn-intel.md)

Supply the vendor domain.

No measured churn rate, guaranteed savings or security clearance.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "saas-churn-trigger-digest",
  "source": "recipe",
  "input": {
    "domain": "slack.com"
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 25,
  "max_credits": 75
}
```

Successful runs cost 25 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (1 Built-In Presets)

- **B008** — Which issues led to a reported move between two tools?

### Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `products` | tuple<string, string> | **Yes** | minItems: `2`, maxItems: `2` | — |
| `pilot` | object ({ from, trigger, min_excess_cases, currency, spend_minor, ... }) | No | — | Optional buyer threshold. Matched cancellations minus opposing unflagged reports in this sample only. |
| `lookback_days` | integer | No | min: `1`, max: `90` | Ledger event window, default 30 days. |
| `join_days` | integer | No | min: `0`, max: `30` | Maximum ticket-to-termination distance, default 7 days. |
| `samples` | array<object ({ observed_at, reports, reviews, ledger, complete, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `reports`, `reviews`, `ledger`, `complete`, `discussion`. |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "saas-churn-trigger-digest",
  "input": {
    "products": [
      "board-a",
      "board-b"
    ],
    "samples": [
      {
        "observed_at": "2026-05-01T09:00:00Z",
        "reports": [
          {
            "case_id": "r1",
            "source": "reddit",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r2",
            "source": "capterra",
            "status": "complaint",
            "from": "board-a",
            "triggers": [
              "support"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-08T09:00:00Z",
        "reports": [
          {
            "case_id": "repost",
            "origin_id": "r1",
            "source": "hacker_news",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r3",
            "source": "reddit",
            "status": "considering",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "export"
            ]
          }
        ],
        "reviews": [
          {
            "id": "r4",
            "source": "capterra",
            "product": "board-a",
            "switchedFrom": [
              {
                "slug": "board-b"
              }
            ],
            "reason_tags": [
              "integration"
            ],
            "incentivized": true
          },
          {
            "id": "r5",
            "source": "g2",
            "productSlug": "board-b",
            "switchedFrom": true
          }
        ]
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "saas-churn-trigger-digest",
  "input": {
    "products": [
      "board-a",
      "board-b"
    ],
    "samples": [
      {
        "observed_at": "2026-05-01T09:00:00Z",
        "reports": [
          {
            "case_id": "r1",
            "source": "reddit",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r2",
            "source": "capterra",
            "status": "complaint",
            "from": "board-a",
            "triggers": [
              "support"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-08T09:00:00Z",
        "reports": [
          {
            "case_id": "repost",
            "origin_id": "r1",
            "source": "hacker_news",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r3",
            "source": "reddit",
            "status": "considering",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "export"
            ]
          }
        ],
        "reviews": [
          {
            "id": "r4",
            "source": "capterra",
            "product": "board-a",
            "switchedFrom": [
              {
                "slug": "board-b"
              }
            ],
            "reason_tags": [
              "integration"
            ],
            "incentivized": true
          },
          {
            "id": "r5",
            "source": "g2",
            "productSlug": "board-b",
            "switchedFrom": true
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 80
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `8 credits` (`$0.08`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](#competitor-ad-angle-tracker) (`8 cr` / `$0.08`)
- [Public disclosure timeline](#patent-prior-art-timeline) (`12 cr` / `$0.12`)

<a id="patent-prior-art-timeline"></a>

## Async Monitor #6: Public disclosure timeline

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Monitor ID:** `patent-prior-art-timeline`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 12 credits ($0.12) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** R&D and patent search teams  

### Overview

Verify patent index leads against publication records. Compare features in one version before a cutoff, then collapse families, arXiv versions and syndicated news for the timeline.

### Scheduled recipe · [R11 Patent Prior Art, Claims & Academic Overlap](../recipes/patent-prior-art-landscape.md)

Supply invention keywords or a publication number, optionally a patent office.

Screening only. No patentability, novelty or freedom-to-operate opinion.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "patent-prior-art-timeline",
  "source": "recipe",
  "input": {
    "query": "wireless charging"
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 20,
  "max_credits": 60
}
```

Successful runs cost 20 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

### Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

### Supported Scenarios (1 Built-In Presets)

- **B036** — Which public document appeared first for a prototype?

### Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `topic` | string | **Yes** | minLen: `1`, maxLen: `100` | — |
| `cutoff_on` | string | No | format: `date` | Exclusive research cutoff. Same-day publications require time evidence. |
| `cutoff_source` | object ({ publication_id, basis }) | No | — | Use the specified EP original as a date reference only. Select B220 filing or publication explicitly. No priority inference. |
| `required_features` | array<string> | No | minItems: `1`, maxItems: `8` | Short IDs to compare within each document. |
| `samples` | array<object ({ observed_at, leads, records })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `leads`, `records`. |

### Snapshot workflow and examples

#### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `12 credits` (`$0.12`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "patent-prior-art-timeline",
  "input": {
    "topic": "Example optical alignment mechanism",
    "cutoff_on": "2026-03-15",
    "required_features": [
      "sensor",
      "feedback"
    ],
    "samples": [
      {
        "observed_at": "2026-04-15T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "US20260000001A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-04-02"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v2",
            "published_on": "2026-03-20",
            "features": [
              "sensor",
              "feedback"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story?utm_source=feed",
            "published_on": "2026-02-21"
          }
        ]
      },
      {
        "observed_at": "2026-04-22T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "EP1234567A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-03-01",
            "features": [
              "sensor",
              "feedback"
            ],
            "locator": "Claim 2"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v1",
            "submitted_on": "2026-02-01",
            "published_on": "2026-02-03",
            "features": [
              "sensor"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story",
            "published_on": "2026-02-21"
          },
          {
            "kind": "patent",
            "family_id": "F2",
            "publication_id": "WO2025000001A1",
            "priority_on": "2021-02-01",
            "filed_on": "2022-01-10"
          }
        ]
      }
    ]
  }
}'
```

#### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "patent-prior-art-timeline",
  "input": {
    "topic": "Example optical alignment mechanism",
    "cutoff_on": "2026-03-15",
    "required_features": [
      "sensor",
      "feedback"
    ],
    "samples": [
      {
        "observed_at": "2026-04-15T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "US20260000001A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-04-02"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v2",
            "published_on": "2026-03-20",
            "features": [
              "sensor",
              "feedback"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story?utm_source=feed",
            "published_on": "2026-02-21"
          }
        ]
      },
      {
        "observed_at": "2026-04-22T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "EP1234567A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-03-01",
            "features": [
              "sensor",
              "feedback"
            ],
            "locator": "Claim 2"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v1",
            "submitted_on": "2026-02-01",
            "published_on": "2026-02-03",
            "features": [
              "sensor"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story",
            "published_on": "2026-02-21"
          },
          {
            "kind": "patent",
            "family_id": "F2",
            "publication_id": "WO2025000001A1",
            "priority_on": "2021-02-01",
            "filed_on": "2022-01-10"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 120
}'
```

#### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

### Snapshot limits and billing

- **Per Preview / First Report Claim:** `12 credits` (`$0.12`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

### Other Asynchronous Monitors

- [AI citations vs organic search visibility](#geo-vs-seo-visibility-monitor) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](#funded-hiring-velocity-monitor) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](#sec-rumor-earnings-clock) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](#competitor-ad-angle-tracker) (`8 cr` / `$0.08`)
- [SaaS switch triggers](#saas-churn-trigger-digest) (`8 cr` / `$0.08`)
