# #9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/max-fob-reverse-calc) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/max-fob-reverse-calc.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fmax-fob-reverse-calc/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/max-fob-reverse-calc`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/max-fob-reverse-calc` (`calculate_max_fob_reverse`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/max-fob-reverse-calc` (`v1.6.1`, `status: active`)  
> **Price:** `3 credits` (`$0.03` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Cross-Border Pricing & Sourcing Economics  
> **Target Audience:** Amazon/Shopify sellers, sourcing agents & ERP margin calculators  
> **Latency Target:** <15ms deterministic · **Execution Mode:** Pure deterministic local engine

## Overview

Use before negotiating CN/HK factory bids when working backward from US retail price and target margin to solve max whole-cent FOB across MOQ tiers. Supply US retail price, target margin %, product/HTS info, and optional supplier MOQ quotes. Returns max_unit_fob_usd ceiling, ranked supplier bids, and break-even units so quotes protect margin. $0.03/call ($0 on errors). Dated USITC/carrier estimate; confirm final duties with broker.

**Tags:** `max-fob-calculator` `reverse-landed-cost` `fob-negotiation` `target-margin` `amazon-fba-margin` `sourcing-negotiation` `moq-comparison` `supplier-quote` `unit-economics` `us-china-tariff` `ecommerce-economics`

## Supported Scenarios (2 Built-In Presets)

- **Amazon FBA Target-Margin Max FOB Price Solver ($0.03)** — Find the maximum bid and minimum sales for each MOQ. Compare a counteroffer, a higher retail price and FBA resizing.
- **Supplier MOQ Quote Tier Benchmark & Counter-Offer Calculator** — Check whether switching freight meets the target at the same supplier price before taking a larger MOQ.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `retail_price_usd` | number | **Yes** | min: `0.01`, max: `100000` | USD per sellable unit, before selling fees. Use whole cents. |
| `target_net_margin_pct` | number | No | default: `25`, min: `1`, max: `85` | Target contribution as % of sales after all supplied costs. Rates allow up to four decimals. |
| `hts_code` | string | No | minLen: `6`, maxLen: `16` | 6, 8 or 10 digit HTSUS. Use instead of duty_rate_pct. |
| `duty_rate_pct` | number | No | min: `0`, max: `200` | Total ad valorem rate for a manual scenario. Omit with HTS. |
| `chapter99_applies` | boolean | No | — | Chapter 99 entry threshold for a manual duty rate. Defaults to true for a positive rate. |
| `origin_country` | enum (`CN`, `HK`) | No | default: `"CN"` | Two-letter ISO origin country code for export tariff treatment (e.g., CN or HK). |
| `entry_date` | string | No | — | Expected CBP entry date YYYY-MM-DD. Rates remain on the stated snapshot. |
| `material_flags` | array<enum (`steel`, `aluminum`, `lithium_battery`, `button_battery`, `wireless_rf`, `food_contact`, ...)> | No | default: `[]`, maxItems: `8` | Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood). |
| `metal_weight_pct` | number | No | min: `0`, max: `100` | Aggregate applicable metal weight % per article for US note 16(c). |
| `informational_material` | boolean | No | — | Chapter 49 only. Confirm eligibility for 9903.05.92 (publications, photographs or other informational materials). Defaults to true for 4901–4905 only. |
| `net_weight_kg` | number | No | > `0`, max: `100000000000` | Net shipment kg excluding packaging. Scaled by quantity for identical MOQ units. |
| `quantity` | integer | No | default: `500`, min: `1`, max: `10000000` | Imported units. Use pairs for a rate per pair. |
| `sellable_units` | integer | No | min: `1`, max: `10000000` | Units sold from this shipment. Defaults to quantity. |
| `shipping_mode` | enum (`express_air`, `air_freight`, `ocean_lcl`, `ocean_fcl`) | No | default: `"ocean_lcl"` | Freight mode for cost modeling: express_air, air_freight, ocean_lcl, or ocean_fcl. |
| `freight_per_unit_usd` | number | No | min: `0`, max: `10000` | Freight per imported unit across MOQs. With no freight or packing data the illustrative fallback is $0.85. |
| `freight_usd` | number | No | min: `0`, max: `5000000` | Total freight for quantity and shipping_mode, excluding duty. Mutually exclusive with per-unit freight and carrier comparisons. |
| `freight_quotes_usd` | object ({ express_air, air_freight, ocean_lcl, ocean_fcl }) | No | — | Compare 2–4 carrier totals for the same shipment, including shipping_mode. Exclude duties and CBP fees. No benchmarks or freight_usd. |
| `unit_weight_kg` | number | No | > `0`, max: `10000` | Packed gross kg per imported unit. |
| `units_per_carton` | integer | No | min: `1`, max: `100000` | Units per carton. Omission with dimensions assumes a single carton. |
| `carton_cm` | object ({ length, width, height }) | No | — | Master carton for benchmark freight. Supply units_per_carton and gross unit_weight_kg too. |
| `compare_shipping` | boolean | No | — | Compare all four modes with weight and packing, or only the modes included in freight_quotes_usd. Ocean HMF is recalculated. |
| `other_costs_usd` | number | No | min: `0`, max: `5000000` | Fixed non-dutiable costs per shipment, also applied once at each MOQ. |
| `platform_referral_fee_pct` | number | No | default: `15`, min: `0`, max: `50` | Marketplace referral/commission fee percentage (e.g., 15 for standard Amazon referral fee). |
| `fulfillment_fee_usd` | number | No | min: `0`, max: `5000` | Per sellable unit. Overrides the modeled FBA fee and disables modeled trim savings. |
| `package_dims` | object ({ length_cm, width_cm, height_cm, unit_weight_kg, min_inner_mm, ... }) | No | — | FBA retail unit. Optional resize costs are non-dutiable buyer expenses for one order. |
| `target_acos_pct` | number | No | default: `15`, min: `0`, max: `70` | Ad spend as a percentage of total revenue. |
| `returns_allowance_pct` | number | No | default: `3`, min: `0`, max: `30` | Expected customer return/refund rate percentage deducted from net margin. |
| `other_variable_cost_usd` | number | No | default: `0`, min: `0`, max: `5000` | Other cost per sellable unit. |
| `supplier_quotes` | array<object ({ label, moq, quoted_fob_usd, freight_usd, sellable_units })> \| object ({ sku, lane, as_of, quotes_csv, broker_csv, ... }) | No | default: `[]` | Optional array of up to 6 supplier MOQ quotes (unit_fob_usd, moq_units, lead_time_days) to rank against the ceiling. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/max-fob-reverse-calc" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "retail_price_usd": 44.99,
  "target_net_margin_pct": 22,
  "hts_code": "9503.00.0073",
  "origin_country": "CN",
  "quantity": 1000,
  "shipping_mode": "ocean_lcl",
  "freight_per_unit_usd": 0.95,
  "platform_referral_fee_pct": 15,
  "target_acos_pct": 15,
  "returns_allowance_pct": 3,
  "package_dims": {
    "length_cm": 44.5,
    "width_cm": 34,
    "height_cm": 20.8,
    "unit_weight_kg": 1.4
  },
  "supplier_quotes": [
    {
      "label": "MOQ 500",
      "moq": 500,
      "quoted_fob_usd": 7.5
    },
    {
      "label": "MOQ 1000",
      "moq": 1000,
      "quoted_fob_usd": 6.15
    },
    {
      "label": "MOQ 3000",
      "moq": 3000,
      "quoted_fob_usd": 5.5
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/max-fob-reverse-calc` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/max-fob-reverse-calc` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `calculate_max_fob_reverse`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "calculate_max_fob_reverse",
    "arguments": {
      "retail_price_usd": 44.99,
      "target_net_margin_pct": 22,
      "hts_code": "9503.00.0073",
      "origin_country": "CN",
      "quantity": 1000,
      "shipping_mode": "ocean_lcl",
      "freight_per_unit_usd": 0.95,
      "platform_referral_fee_pct": 15,
      "target_acos_pct": 15,
      "returns_allowance_pct": 3,
      "package_dims": {
        "length_cm": 44.5,
        "width_cm": 34,
        "height_cm": 20.8,
        "unit_weight_kg": 1.4
      },
      "supplier_quotes": [
        {
          "label": "MOQ 500",
          "moq": 500,
          "quoted_fob_usd": 7.5
        },
        {
          "label": "MOQ 1000",
          "moq": 1000,
          "quoted_fob_usd": 6.15
        },
        {
          "label": "MOQ 3000",
          "moq": 3000,
          "quoted_fob_usd": 5.5
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/max-fob-reverse-calc` request without an API key to receive an `HTTP 402` quote for **$0.03 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Amazon FBA Target-Margin Max FOB Price Solver ($0.03)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/amazon-fba-target-margin-max-fob-price-solver-0-03) (`unitcostlab-meta-api`)
- [Supplier MOQ Quote Tier Benchmark & Counter-Offer Calculator](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/supplier-moq-quote-tier-benchmark-counter-offer-calculator) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `3 credits` (`$0.03`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
