# UnitCostLab Meta-API Studio

UnitCostLab is the umbrella brand for all our Meta-APIs across industries. Each API serves a specific audience and use case.

## Current collection · 12 Live Deterministic APIs Across Trade, Compliance, DevSecOps & E-Commerce (v1.4.0)

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP](https://img.shields.io/badge/MCP-12%20Live%20Tools-6f42c1?style=flat-square)](https://api.unitcostlab.com/mcp)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![USITC](https://img.shields.io/badge/USITC-2026HTSRev24-0366d6?style=flat-square)](docs/CN_US_LANDED_COST.md)
[![Sanctions](https://img.shields.io/badge/DHS%20UFLPA%20%2B%20OFAC-10%2C323%20snapshot%20records-d73a49?style=flat-square)](docs/FOUR_API_FIELD_GUIDE.md)

Twelve deterministic Meta-APIs exposed through **one core engine and four delivery shells** (Stripe Prepaid REST, Streamable HTTP MCP `/mcp`, Apify Standby & Standard Dataset Run Pay-Per-Event, Monid Connector, plus `x402` Base USDC middleware). All 12 endpoints share one fine-grained prepaid credit ledger (`cent_v2`: `1 credit = $0.01`, priced from `3` to `24` credits / `$0.03–$0.24`) and a strict `HTTP 400/401/402/413/429/503 = $0.00` zero-charge contract.

Designed for AI agents, compliance automation, CI/CD release gates, pricing engines, and sourcing copilots: **compact JSON payloads, deterministic local rules + real-time zero-cost official APIs (`api.fda.gov`, OSV.dev, RDAP, npm/PyPI, CPSC), temporal `as_of_date` rulebook gating, SSRF-hardened outbound HTTP, and strict zero-charge protection on errors.**

---

## Twelve Live Production APIs & MCP Tools (`https://api.unitcostlab.com`)

| # | REST Endpoint | MCP Tool Name | Price (`$0.01/cr`) | Landing Page & What It Solves |
| :-: | :--- | :--- | :---: | :--- |
| **#1** | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `12 cr` (`$0.12`) | [`/tools/cn-us-landed-cost`](https://api.unitcostlab.com/tools/cn-us-landed-cost) · **CN/HK to US import planning** · Estimate MFN, 301, 232 and MPF/HMF, screen AD/CVD and CPSC risks, compare freight quotes and calculate contribution and purchase limits. [Local version and worked example](docs/CN_US_LANDED_COST.md) |
| **#2** | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `12 cr` (`$0.12`) | [`/tools/packaging-fee-cliff`](https://api.unitcostlab.com/tools/packaging-fee-cliff) · **Packaging**: US FBA & UPS/FedEx Ground fee-cliff tier drops with bulge tolerance, carton walls, factory dimensions & first-year payback. |
| **#3** | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `12 cr` (`$0.12`) | [`/tools/us-compliance-guard`](https://api.unitcostlab.com/tools/us-compliance-guard) · **US Product Safety**: 2026-07 CPSC eFiling, CPC/GCC, GTIN check, live SaferProducts recall matching & EPA/FDA/FTC/UL/Prop 65 listing copy linter. |
| **#4** | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `24 cr` (`$0.24`) | [`/tools/china-supplier-audit`](https://api.unitcostlab.com/tools/china-supplier-audit) · **Supplier Due Diligence**: DHS UFLPA & OFAC SDN screening, GB 32100 USCC check, industrial cluster alignment & R13 proxy-export triage. |
| **#5** | `POST /v1/cert-lab-verify` | `verify_product_cert_and_lab` | `24 cr` (`$0.24`) | [`/tools/cert-lab-verify`](https://api.unitcostlab.com/tools/cert-lab-verify) · **Certificates & Labs**: CPSC-accepted lab branch/scope check, live openFDA 510(k)/De Novo/PMA/registration checks & UL/FCC scope conflict flags. |
| **#6** | `POST /v1/us-job-posting-compliance` | `check_us_job_posting_compliance` | `12 cr` (`$0.12`) | [`/tools/us-job-posting-compliance`](https://api.unitcostlab.com/tools/us-job-posting-compliance) · **HR Compliance**: US multi-state pay transparency across 18 jurisdictions (incl. temporal DE `2027-09-26`) & ATS-to-job-board drift detection. |
| **#7** | `POST /v1/promo-price-compliance` | `check_promo_price_compliance` | `12 cr` (`$0.12`) | [`/tools/promo-price-compliance`](https://api.unitcostlab.com/tools/promo-price-compliance) · **Promotional Pricing**: EU Omnibus Art. 6a (`Aldi Süd C-330/23`) 30-day lowest prior price, member-state progressive-reduction math, UK DMCC & US FTC/CA. |
| **#8** | `POST /v1/app-sdk-privacy-diff` | `check_app_sdk_privacy_diff` | `12 cr` (`$0.12`) | [`/tools/app-sdk-privacy-diff`](https://api.unitcostlab.com/tools/app-sdk-privacy-diff) · **Mobile Privacy CI/CD**: Parses lockfiles/SDK lists to catch Apple `PrivacyInfo.xcprivacy`, Required Reason APIs, ATT & Google Play Data Safety deltas. |
| **#9** | `POST /v1/max-fob-reverse-calc` | `calculate_max_fob_reverse` | `3 cr` (`$0.03`) | [`/tools/max-fob-reverse-calc`](https://api.unitcostlab.com/tools/max-fob-reverse-calc) · **Sourcing Economics**: Inverts target US retail price & net margin % into exact max CN/HK unit FOB, MOQ quote counter-offers & break-even ROAS (`<5ms`). |
| **#10** | `POST /v1/entity-domain-consistency` | `check_entity_domain_consistency` | `8 cr` (`$0.08`) | [`/tools/entity-domain-consistency`](https://api.unitcostlab.com/tools/entity-domain-consistency) · **B2B Fraud & KYB**: Cross-checks entity, payee, email MX/SPF/DMARC, RDAP domain age, website probe & UFLPA/OFAC sanctions snapshot. |
| **#11** | `POST /v1/oss-package-health-audit` | `audit_oss_package_health` | `4 cr` (`$0.04`) | [`/tools/oss-package-health-audit`](https://api.unitcostlab.com/tools/oss-package-health-audit) · **DevSecOps Supply Chain**: Audits npm & PyPI packages via live OSV.dev vulnerabilities, deprecation/staleness signals & commercial license gates. |
| **#12** | `POST /v1/shopify-catalog-diff` | `diff_shopify_catalog` | `5 cr` (`$0.05`) | [`/tools/shopify-catalog-diff`](https://api.unitcostlab.com/tools/shopify-catalog-diff) · **E-Commerce Intel**: Stateless Shopify storefront `/products.json` diff returning added/removed SKUs, price hikes/cuts, discounts & stockout transitions. |

**Portal & Machine Discovery Routes**:
- **Interactive Studio Portal & Tool Directory**: [`https://api.unitcostlab.com`](https://api.unitcostlab.com) · [`/tools`](https://api.unitcostlab.com/tools) · [`/tools/<slug>`](https://api.unitcostlab.com/tools/max-fob-reverse-calc) (HTML for browsers; `Accept: text/markdown` for Markdown; JSON on `/`)
- **Docs & Pricing**: [`https://api.unitcostlab.com/docs`](https://api.unitcostlab.com/docs) · [`https://api.unitcostlab.com/pricing`](https://api.unitcostlab.com/pricing)
- **Machine Discovery**: [`/openapi.json`](https://api.unitcostlab.com/openapi.json) · [`/monid-connector.json`](https://api.unitcostlab.com/monid-connector.json) · [`/.well-known/webmcp.json`](https://api.unitcostlab.com/.well-known/webmcp.json) · [`/llms.txt`](https://api.unitcostlab.com/llms.txt) · [`/sitemap.xml`](https://api.unitcostlab.com/sitemap.xml) · [`/healthz`](https://api.unitcostlab.com/healthz) · [`/v1/account/balance`](https://api.unitcostlab.com/v1/account/balance)

> **Zero-Charge Guarantee**: Invalid requests (`HTTP 400`), auth failures (`HTTP 401`), insufficient balance (`HTTP 402`), rate limits (`HTTP 429`), and upstream/budget failures (`HTTP 503`) **never charge** across all four billing rails (Stripe Credits, Apify PPE, Monid, x402).

---

## Quick Usage

[CN/HK → US · 中文使用指南、接口对照与可复算订单](docs/CN_US_LANDED_COST.md)

The local #1 upgrade uses 23,193 USITC Rev. 24 rows, including 19,831 ten-digit lines. Check the target deployment’s `/openapi.json` before using the new fields. Run the local example in the guide to compare carrier quotes without a paid request.

[Local examples, sources and verification limits for APIs #2–5 (中文)](docs/FOUR_API_FIELD_GUIDE.md) · [2026 Matrix Playbook (`12 → 25` & 60+ Scenarios)](docs/MATRIX_PLAYBOOK_2026.md)

### 1. REST API Examples (`curl`)

```bash
# #1 CN/HK -> US Landed Cost (12 credits / $0.12)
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

# #9 Reverse Target-Margin Max FOB & MOQ Quote Negotiator (3 credits / $0.03)
curl -X POST https://api.unitcostlab.com/v1/max-fob-reverse-calc \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "retail_price_usd": 44.99,
    "target_net_margin_pct": 22,
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "quantity": 1000,
    "shipping_mode": "ocean_lcl",
    "supplier_quotes": [
      { "label": "Factory A (MOQ 1000)", "unit_fob_usd": 5.8, "moq": 1000 }
    ]
  }'

# #10 B2B Entity, Payee, Email & RDAP/DNS Domain Consistency Checker (8 credits / $0.08)
curl -X POST https://api.unitcostlab.com/v1/entity-domain-consistency \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "claimed_entity_name": "Shenzhen Apex Electronics Co., Ltd.",
    "payee_name": "Apex Trade HK Limited",
    "website_domain": "example.com",
    "contact_email": "sales@example.com",
    "run_live_checks": true
  }'

# #11 OSS Package Health, OSV Vulnerability & Commercial License Auditor (4 credits / $0.04)
curl -X POST https://api.unitcostlab.com/v1/oss-package-health-audit \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "packages": [{ "ecosystem": "npm", "name": "zod", "version": "3.24.2" }],
    "license_policy": "commercial_permissive_only",
    "live_lookup": true
  }'

# #12 Stateless Shopify Storefront Catalog & Price Diff Engine (5 credits / $0.05)
curl -X POST https://api.unitcostlab.com/v1/shopify-catalog-diff \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "baseline_products": [{ "id": "p1", "handle": "desk-lamp", "title": "LED Desk Lamp", "variants": [{ "id": "v1", "title": "Default", "price": 49.0, "available": true }] }],
    "current_products": [{ "id": "p1", "handle": "desk-lamp", "title": "LED Desk Lamp", "variants": [{ "id": "v1", "title": "Default", "price": 39.0, "compare_at_price": 49.0, "available": true }] }]
  }'
```

### 2. Remote MCP Server (Claude Desktop / Cursor / Windsurf / Agents)

One single MCP connection exposes all **12 live tools**:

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
- **Shell 1 — x402 + Bazaar**: Base Mainnet USDC (`eip155:8453`, `$0.03–$0.24`, post-200 settlement)
- **Shell 2 — Stripe Prepaid Credit Packs**: `$10` (1,020 credits) / `$49` (5,520 credits) / `$199` (25,200 credits) with HMAC-verified webhook + self-serve `/checkout/success` key claim (`cent_v2`: `1 credit = $0.01`, `3–24 credits/call`)
- **Shell 3 — Apify Standby MCP + Standard Dataset Run / Public Tasks**: Dockerized dual-mode Actor charging `unitcost-credit` (`$0.01/unit`, `count = 3..24`) strictly after valid execution / Dataset push, with dedicated Store-compliant `.actor/README.md` and `UNITCOSTLAB_ENABLED_TOOLS` filtering for 4 vertical thin-shell Actors
- **Shell 4 — Monid Provider**: Declarative connector manifest at `/monid-connector.json` (12 endpoints)

---

## Local Development & Matrix Tooling

```bash
npm install
npm run sync:hts          # All 96 commodity chapters. Requires a reviewed USITC revision.
node --import tsx scripts/verify-landed-cost.ts  # Offline full-schedule audit
npm run sync:sanctions       # Preview DHS UFLPA and OFAC SDN organization data (append -- --write to update)
npm run sync:cpsc-labs       # Preview the CPSC lab and scope directory (append -- --write to update)
npm run sync:adcvd           # Sync live Federal Register US ITA AD/CVD & anti-circumvention notices
npm run matrix:export-apify  # Sync .actor/* OpenAPI/PPE/Dataset schemas, Public Tasks & 4 thin-shell Actors
npm run matrix:scaffold -- --slug <slug> --mcp <mcp_name> --credits <n> --group <group>
npm run typecheck            # TypeScript strict check
npm run build                # Compile to dist/
npm test                     # Full regression, 12-tool matrix, Apify dual-mode, portal & four-shell test suite
npm run bench                # Latency & payload size benchmark
npm start                    # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimates and public-domain rule/sanctions/openFDA/OSV/RDAP screening (`USITC HTSUS`, `US ITA AD/CVD`, `CBP FY2027`, `CPSC SaferProducts`, `DHS UFLPA`, `OFAC SDN`, `openFDA`, `OSV.dev`, npm/PyPI registries, IANA/RIR RDAP, US state pay transparency statutes, EU Omnibus Directive 98/6/EC Art. 6a / CJEU C-330/23, UK DMCC Act 2024, US FTC / CA § 17501, and Apple PrivacyInfo.xcprivacy / Google Play Data Safety documentation). Never fabricates lookups for WAF-restricted portals (UL Product iQ / FCC EAS) and does not constitute a binding CBP ruling or legal opinion.

Built by **[UnitCostLab](https://unitcostlab.com)**.
