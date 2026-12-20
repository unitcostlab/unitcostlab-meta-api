# #1 China to US Landed Cost, Tariff, Freight & Margin Calculator

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/cn-us-landed-cost) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/cn-us-landed-cost.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcn-us-landed-cost/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/cn-us-landed-cost`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/cn-us-landed-cost` (`calculate_cn_us_landed_cost`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/cn-us-landed-cost` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Cross-Border Trade & Customs  
> **Target Audience:** Sourcing agents, ERP pricing engines & US importers  
> **Latency Target:** <150ms deterministic / <3s Mode B · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

**Tags:** `customs` `tariff` `us-china-trade` `hts-code` `landed-cost` `import-duty` `section-301` `ad-cvd` `anti-circumvention` `uflpa` `cpsc-compliance` `freight-calculator` `profit-margin` `ecommerce-sourcing` `supply-chain`

## Supported Scenarios (4 Built-In Presets)

- **China to US Toy Tariff & CPSC Landed Cost (HTS 9503)** — Compute stacked 2026 Section 301 + 9903.05.31 duties, CBP MPF floor & CPSC flags for plush toys.
- **Playing Cards from China — Compare Three Freight Quotes and FOB Limits** — Compare sample express, air cargo and ocean LCL quotes for 500 decks. Include HMF and check a 30% contribution target on 480 sellable decks.
- **China Lithium Electronics & Transshipment AD/CVD Tariff Audit** — Screen electronics HTS codes, ocean HMF, UN38.3 hazmat flags, and VN/MY anti-circumvention risk.
- **Check the entry date against published tariff milestones** — Review a shipment crossing a US entry rule change. Keep the HTS snapshot rate distinct from future rules.

## Input Parameters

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

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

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

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/cn-us-landed-cost` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/cn-us-landed-cost` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `calculate_cn_us_landed_cost`:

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

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/cn-us-landed-cost` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [China to US Toy Tariff & CPSC Landed Cost (HTS 9503)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/china-to-us-toy-tariff-cpsc-landed-cost-hts-9503) (`unitcostlab-meta-api`)
- [China to US Playing Cards Freight Quotes & Margin Compare](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/china-to-us-playing-cards-freight-quotes-margin-compare) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
