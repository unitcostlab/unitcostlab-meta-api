# UnitCostLab Meta-API Studio

UnitCostLab is the umbrella brand for all our Meta-APIs across industries. Each API serves a specific audience and use case.

## Current collection · 4 Live CN/HK → US Sourcing & Compliance APIs

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP](https://img.shields.io/badge/MCP-4%20Live%20Tools-6f42c1?style=flat-square)](https://api.unitcostlab.com/mcp)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![USITC](https://img.shields.io/badge/USITC-2026HTSRev24%20(9%2C627%20lines)-0366d6?style=flat-square)](https://api.unitcostlab.com/healthz)
[![Sanctions](https://img.shields.io/badge/DHS%20UFLPA%20%2B%20OFAC-3%2C269%20records-d73a49?style=flat-square)](https://api.unitcostlab.com/healthz)

Four deterministic **2026 China & Hong Kong → United States** sourcing, packaging, compliance, and supplier due-diligence Meta-APIs exposed through **one core engine and four delivery shells** (Stripe Prepaid REST, Streamable HTTP MCP `/mcp`, Apify Standby Pay-Per-Event, Monid Connector, plus `x402` Base USDC middleware).

Designed specifically for AI agents, sourcing copilots, Amazon FBA sellers, and cross-border procurement pipelines: **compact JSON payloads, `<50ms` deterministic local rules, zero hallucinated customs records, and strict zero-charge protection on errors.**

---

## Four Live Flagship APIs & MCP Tools (`https://api.unitcostlab.com`)

| # | REST Endpoint | MCP Tool Name | Price | What It Solves |
| :-: | :--- | :--- | :---: | :--- |
| **#1** | `POST /v1/cn-us-landed-cost` | `calculate_cn_us_landed_cost` | `1 credit` (`$0.12`) | **2026 CN/HK → US Landed Cost + R03/R04**: USITC `2026HTSRev24` (9,627 lines), Section 301 + 12.5% Forced Labor (`9903.05.31`/`9903.05.43`), Section 232, FY2027 MPF/HMF, real rate-card volumetric freight, R03 HTS disambiguation question, and R04 optional ETD/Entry transit tariff risk window. |
| **#2** | `POST /v1/packaging-fee-cliff` | `check_packaging_fee_cliff` | `1 credit` (`$0.12`) | **2026 FBA & UPS/FedEx Packaging Fee Cliff Optimizer**: Reverse-tolerance millimeter trim recommendations (default `2mm` carton bulge margin + `min_inner_mm` floor + hard weight-lock guard) across 2026 Amazon US FBA size tiers & 2026 UPS/FedEx Ground AHS/LPS surcharges. |
| **#3** | `POST /v1/us-compliance-guard` | `check_us_product_compliance` | `1 credit` (`$0.12`) | **2026-07 US CPSC eFiling & Listing Compliance Guard**: Mandatory July 8, 2026 CPSC eFiling & CBP PGA determination, CPC/GCC/Reese's Law (`16 CFR 1263`)/FCC/UN38.3/FDA Food Contact & MoCRA/Prop 65 checklist, Amazon adult-collectible/TCG false-positive toy warning, GS1 UPC/GTIN leading-zero + Mod-10 check, and live CPSC recalls. |
| **#4** | `POST /v1/china-supplier-audit` | `audit_china_supplier` | `2 credits` (`$0.24`) | **China Supplier Due Diligence, UFLPA/OFAC & R13 Proxy-Export Audit**: `<5ms` screening against 3,269 real U.S. DHS UFLPA & Treasury OFAC SDN records, GB 32100-2015 18-digit USCC checksum & entity decoding, 14-belt factory vs. trading-company scoring, and the R13 anti-false-negative proxy-export protocol (zero fabricated BOLs). |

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

# #4 China Supplier UFLPA / OFAC & R13 Proxy-Export Audit (2 credits)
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
```

### 2. Remote MCP Server (Claude Desktop / Cursor / Windsurf / Agents)

One single MCP connection exposes all **4 live tools**:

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
- **Shell 2 — Stripe Prepaid Credit Packs**: `$10` (85 credits) / `$49` (460 credits) / `$199` (2,100 credits) with HMAC-verified webhook + self-serve `/checkout/success` key claim (`1 credit` for `#1/#2/#3`, `2 credits` for `#4`)
- **Shell 3 — Apify Standby MCP + Pay-Per-Event**: Dockerized Standby server charging `landed-cost-calc` (`count=1` for `#1/#2/#3`, `count=2` for `#4`) strictly after valid tool execution
- **Shell 4 — Monid Provider**: Declarative connector manifest at `/monid-connector.json`

---

## Local Development & Verification

```bash
npm install
npm run sync:hts          # Sync live USITC 2026HTSRev24 (20 high-frequency chapters -> SQLite FTS5)
npm run sync:sanctions    # Sync live U.S. DHS UFLPA + U.S. Treasury OFAC SDN snapshot (3,269 records)
npm run typecheck         # TypeScript strict check
npm run build             # Compile to dist/
npm test                  # Full golden regression, 4-tool matrix, portal & four-shell test suite
npm run bench             # Latency & payload size benchmark
npm start                 # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimates and public-domain U.S. federal rule/sanctions screening (`USITC HTSUS`, `CBP FY2027`, `CPSC SaferProducts`, `DHS UFLPA`, `OFAC SDN`). Excludes company-specific AD/CVD orders and does not constitute a binding CBP ruling or legal opinion.

Built by **[UnitCostLab](https://unitcostlab.com)**.
