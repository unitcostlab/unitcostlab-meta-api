# UnitCostLab Meta-API Studio

UnitCostLab is the umbrella brand for all our Meta-APIs across industries. Each API serves a specific audience and use case.

## Current collection · 8 Live Deterministic APIs Across Trade, Compliance, HR, Pricing & Mobile CI/CD (v1.3.0)

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP](https://img.shields.io/badge/MCP-8%20Live%20Tools-6f42c1?style=flat-square)](https://api.unitcostlab.com/mcp)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![USITC](https://img.shields.io/badge/USITC-2026HTSRev24%20(9%2C627%20lines)-0366d6?style=flat-square)](https://api.unitcostlab.com/healthz)
[![Sanctions](https://img.shields.io/badge/DHS%20UFLPA%20%2B%20OFAC-10%2C323%20snapshot%20records-d73a49?style=flat-square)](docs/FOUR_API_FIELD_GUIDE.md)

Eight deterministic Meta-APIs exposed through **one core engine and four delivery shells** (Stripe Prepaid REST, Streamable HTTP MCP `/mcp`, Apify Standby Pay-Per-Event, Monid Connector, plus `x402` Base USDC middleware). Each endpoint targets a distinct workflow and audience while sharing one prepaid credit ledger and a strict `HTTP 400/429/503 = $0.00` zero-charge contract.

Designed for AI agents, compliance automation, CI/CD release gates, pricing engines, and sourcing copilots: **compact JSON payloads, `<50ms` deterministic local rules + real-time official `api.fda.gov` checks, temporal `as_of_date` rulebook gating, and strict zero-charge protection on errors.**

---

## Eight Live Production APIs & MCP Tools (`https://api.unitcostlab.com`)

| # | REST Endpoint | MCP Tool Name | Price | Domain & What It Solves |
| :-: | :--- | :--- | :---: | :--- |
| **#1** | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 credits` (`$0.12`) | **Cross-Border Trade & Customs (v1.2)**: USITC `2026HTSRev24` (9,627 lines), Section 301 + 12.5% Forced Labor (`9903.05.31`/`9903.05.43`), Section 232, FY2027 MPF/HMF, real rate-card volumetric freight, R03 disambiguation, R04 transit tariff window, and US ITA AD/CVD & SE Asia/Mexico anti-circumvention + DHS UFLPA radar. |
| **#2** | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `12 credits` (`$0.12`) | **Packaging** · Estimate FBA and UPS/FedEx Ground tier drops with weight, dimensional rounding, carton walls and bulge constraints. Get factory and inspection dimensions, break-even savings and first-year net. Confirm prices against actual quotes. |
| **#3** | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 credits` (`$0.12`) | **US product safety and listings** · Check CPC/GCC, battery and RF documents, CPSC filing dates by entry route, missing PGA fields, GTIN, live recall candidates and EPA/FDA/FTC/UL/FCC/Prop 65 copy risks. Returns a priority action. |
| **#4** | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 credits` (`$0.24`) | **Supplier due diligence** · Screen the seller, payee, exporter and factory against DHS UFLPA and OFAC SDN organization snapshots. Check USCC, industrial belts, proxy exports and optional Monid/Tendata signals before paying. |
| **#5** | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 credits` (`$0.24`) | **Certificates and laboratories** · Check a specific CPSC branch and test scope. Compare openFDA registrations, 510(k), De Novo and PMA records with product codes and models. Flag UL/FCC scope and manufacturer conflicts for manual review. |
| **#6** | `POST /v1/us-job-posting-compliance` | `check_us_job_posting_compliance` | `12 credits` (`$0.12`) | **HR & Recruiting Compliance**: US multi-state pay transparency checker across 18 jurisdictions (CA, CO, NY, NYC, WA, IL, MD, MA, MN, NJ, VT, DC, HI, upcoming DE `2027-09-26` & CT/NV/RI stage triggers) + ATS-to-job-board drift detector (pay drop, OTE-vs-base mixing, WA fixed-rate exceptions, NY incidental remote nexus, missing employer facts). |
| **#7** | `POST /v1/promo-price-compliance` | `check_promo_price_compliance` | `12 credits` (`$0.12`) | **E-Commerce Promotional Pricing**: EU Omnibus Directive Art. 6a & CJEU Case `C-330/23` (*Aldi Süd*) 30-day statutory lowest prior price & max legal discount % calculator with per-channel history isolation, member-state progressive-reduction rules (DE/NL/IT/ES/BE vs. FR/PL), UK DMCC Act 2024, and US FTC / CA § 17501 checks. |
| **#8** | `POST /v1/app-sdk-privacy-diff` | `check_app_sdk_privacy_diff` | `12 credits` (`$0.12`) | **Mobile Release & Privacy CI/CD**: Parses `Podfile.lock`, `Package.resolved`, Gradle, `pubspec.lock`, `package.json`, or structured SDK arrays to catch Apple mandatory `PrivacyInfo.xcprivacy`/signature SDKs, missing Required Reason APIs, ATT tracking triggers, and Apple App Privacy vs. Google Play Data Safety declaration deltas. |

**Portal & Discovery Routes**:
- **Interactive Studio Portal**: [`https://api.unitcostlab.com`](https://api.unitcostlab.com) (browsers see HTML; `Accept: text/markdown` returns Markdown; default/JSON clients receive machine discovery JSON)
- **Docs & Schema Reference**: [`https://api.unitcostlab.com/docs`](https://api.unitcostlab.com/docs)
- **Pricing & Prepaid Credit Packs**: [`https://api.unitcostlab.com/pricing`](https://api.unitcostlab.com/pricing)
- **Machine Discovery**: [`/openapi.json`](https://api.unitcostlab.com/openapi.json) · [`/monid-connector.json`](https://api.unitcostlab.com/monid-connector.json) · [`/.well-known/webmcp.json`](https://api.unitcostlab.com/.well-known/webmcp.json) · [`/llms.txt`](https://api.unitcostlab.com/llms.txt) · [`/healthz`](https://api.unitcostlab.com/healthz) · [`/v1/account/balance`](https://api.unitcostlab.com/v1/account/balance)

> **Zero-Charge Guarantee**: Invalid requests (`HTTP 400`), insufficient balance (`HTTP 402`), rate limits (`HTTP 429`), and upstream/budget failures (`HTTP 503`) **never charge** across all four billing rails (Stripe Credits, Apify PPE, Monid, x402).

---

## Quick Usage

### 1. REST API Examples (`curl`)

```bash
# #1 CN/HK -> US Landed Cost (with optional R04 transit tariff window)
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
    "units_per_carton": 100,
    "etd_date": "2026-07-05",
    "entry_date": "2026-07-28"
  }'

# #2 Packaging Fee Cliff Optimizer (FBA Small Bulky -> Large Standard)
curl -X POST https://api.unitcostlab.com/v1/packaging-fee-cliff \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "length_cm": 44.5,
    "width_cm": 34.0,
    "height_cm": 20.8,
    "unit_weight_kg": 1.4,
    "channels": ["amazon_fba_us", "ups_ground", "fedex_ground"],
    "unit_price_usd": 29.99,
    "zone": "5_6",
    "tolerance_mm": 2,
    "annual_units": 12000
  }'

# #3 US Product Compliance & 2026-07 CPSC eFiling Guard
curl -X POST https://api.unitcostlab.com/v1/us-compliance-guard \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
    "hts_code": "9504.40.0000",
    "upc": "019621412345",
    "target_audience": "adult_collectible_14plus",
    "material_flags": ["magnets"],
    "sales_channel": "amazon_us"
  }'

# #4 China Supplier UFLPA / OFAC & R13 Proxy-Export Audit (24 credits)
curl -X POST https://api.unitcostlab.com/v1/china-supplier-audit \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "supplier_name": "东莞市华创精密模塑制造有限公司",
    "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
    "uscc": "91441900MA51ABCD10",
    "city_or_address": "Dongguan, Guangdong",
    "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
    "product_category": "molding",
    "provided_bol_count": 0
  }'
# #5 UL / FCC / FDA / CPSC Certificate & Testing Lab Fraud Verification (24 credits)
curl -X POST https://api.unitcostlab.com/v1/cert-lab-verify \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "product_type": "10000mAh portable lithium power bank with Bluetooth tracker",
    "has_wireless_rf": true,
    "claim_type": "certification_mark_listing",
    "fcc_authorization_type": "fcc_sdoc",
    "ul_standard": "UL 1642",
    "lab_name": "Shenzhen Huatongwei Testing Lab",
    "lab_country": "CN",
    "lab_accreditations": ["CNAS"],
    "certificate_holder_name": "Dongguan Xinyuan Energy Co., Ltd.",
    "listing_manufacturer_name": "ApexVolt USA Brand LLC"
  }'

# #6 US Multi-State Job Posting Pay Transparency & Cross-Channel Drift (12 credits / $0.12)
curl -X POST https://api.unitcostlab.com/v1/us-job-posting-compliance \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "job_title": "Senior Backend Engineer (Remote US)",
    "target_jurisdictions": ["CA", "CO", "NY", "WA", "DE"],
    "is_remote": true,
    "employer_headcount_total": 120,
    "source_job": { "pay_min": 180000, "pay_max": 225000, "has_benefits_summary": true, "has_application_deadline": true },
    "published_variants": [{ "channel": "greenhouse_api", "pay_min": null, "pay_max": null }]
  }'

# #7 EU Omnibus Art. 6a (Aldi Süd C-330/23) & UK/US Promo Price Compliance (12 credits / $0.12)
curl -X POST https://api.unitcostlab.com/v1/promo-price-compliance \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "jurisdiction": "EU_DE",
    "channel_id": "de_webshop",
    "promo_start_date": "2026-12-20",
    "promo_price": 72,
    "claimed_reference_price": 100,
    "claimed_discount_pct": 28,
    "price_history": [
      { "date": "2026-11-25", "price": 100, "channel_id": "de_webshop" },
      { "date": "2026-12-02", "price": 80, "channel_id": "de_webshop", "is_promo": true }
    ]
  }'

# #8 Cross-Platform Mobile App SDK Privacy Manifest & Store Declaration Diff (12 credits / $0.12)
curl -X POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "cross_platform",
    "lockfile_format": "podfile_lock",
    "old_lockfile_text": "PODS:\n  - Sentry (8.24.0)\n",
    "new_lockfile_text": "PODS:\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n"
  }'
```

### 2. Remote MCP Server (Claude Desktop / Cursor / Windsurf / Agents)

One single MCP connection exposes all **8 live tools**:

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

### 3. Architecture: One Core, Four Shells

Built on **TypeScript + Node.js 24 + Hono + Zod + native `node:sqlite` FTS5**:
- **Shell 1 — x402 + Bazaar**: Base Mainnet USDC (`eip155:8453`, `$0.12` / `$0.24`, post-200 settlement)
- **Shell 2 — Stripe Prepaid Credit Packs**: `$10` (1,020 credits) / `$49` (5,520 credits) / `$199` (25,200 credits) with HMAC-verified webhook + self-serve `/checkout/success` key claim (`12 credits` for `#1–#3, #6–#8`, `24 credits` for `#4–#5`)
- **Shell 3 — Apify Standby MCP + Pay-Per-Event**: Dockerized Standby server charging `unitcost-credit` (`count=12` for `#1–#3, #6–#8`, `count=24` for `#4–#5`) strictly after valid tool execution
- **Shell 4 — Monid Provider**: Declarative connector manifest at `/monid-connector.json` (8 endpoints)

---

## Local Development & Verification

```bash
npm install
npm run sync:hts          # Sync live USITC 2026HTSRev24 (20 high-frequency chapters -> SQLite FTS5)
npm run sync:sanctions    # Preview DHS UFLPA and OFAC SDN organization data. Append -- --write to back up and update.
npm run sync:cpsc-labs    # Preview the CPSC lab and scope directory. Append -- --write to back up and update.
npm run sync:adcvd        # Sync live Federal Register US ITA AD/CVD & anti-circumvention notices
npm run typecheck         # TypeScript strict check
npm run build             # Compile to dist/
npm test                  # Full golden regression, 8-tool matrix, portal & four-shell test suite
npm run bench             # Latency & payload size benchmark
npm start                 # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimates and public-domain rule/sanctions/openFDA screening (`USITC HTSUS`, `US ITA AD/CVD`, `CBP FY2027`, `CPSC SaferProducts`, `DHS UFLPA`, `OFAC SDN`, `openFDA`, US state pay transparency statutes, EU Omnibus Directive 98/6/EC Art. 6a / CJEU C-330/23, UK DMCC Act 2024, US FTC / CA § 17501, and Apple PrivacyInfo.xcprivacy / Google Play Data Safety documentation). Never fabricates lookups for WAF-restricted portals (UL Product iQ / FCC EAS) and does not constitute a binding CBP ruling or legal opinion.

Built by **[UnitCostLab](https://unitcostlab.com)**.
