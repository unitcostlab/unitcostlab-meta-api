# #2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/packaging-fee-cliff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/packaging-fee-cliff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fpackaging-fee-cliff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/packaging-fee-cliff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/packaging-fee-cliff` (`check_packaging_fee_cliff`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/packaging-fee-cliff` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Parcel Logistics & Fulfillment  
> **Target Audience:** Amazon FBA sellers, 3PL optimizers & packaging engineers  
> **Latency Target:** <25ms deterministic · **Execution Mode:** Pure deterministic local engine

## Overview

Use when sizing boxes to escape 2026 US Amazon FBA size-tier jumps or UPS/FedEx Ground AHS, LPS, and DIM-weight cliffs. Supply outer box dimensions (cm or in) and unit weight (kg or lb). Returns factory_outer_mm trim targets, bulge tolerance, annual net savings, and tooling payback. $0.12/call ($0 on errors). Non-apparel US FBA & contiguous-US Ground only; no customs math.

**Tags:** `amazon-fba` `fba-fee-calculator` `packaging-optimization` `box-dimensions` `ups-surcharges` `fedex-ahs` `lps-surcharge` `dimensional-weight` `ecommerce-fulfillment` `supply-chain`

## Supported Scenarios (2 Built-In Presets)

- **Amazon FBA 2026 Size-Tier Millimeter Trim Optimizer** — Set wall_thickness_mm and min_inner_mm. Compare factory_outer_mm with max_packed_mm and check first_year_net_usd before tooling.
- **UPS & FedEx Ground 2026 AHS/LPS Surcharge Cliff Detector** — Compare Ground rates, handling and large-package fees. Set ground_zone for one zone or merchant_quotes for contract pricing.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `length_cm` | number | No | > `0`, max: `350` | Outer carton length in centimeters (provide cm or in dimensions). |
| `width_cm` | number | No | > `0`, max: `350` | Outer carton width in centimeters (provide cm or in dimensions). |
| `height_cm` | number | No | > `0`, max: `350` | Outer carton height in centimeters (provide cm or in dimensions). |
| `length_in` | number | No | > `0`, max: `140` | Outer carton length in inches (alternative to length_cm). |
| `width_in` | number | No | > `0`, max: `140` | Outer carton width in inches (alternative to width_cm). |
| `height_in` | number | No | > `0`, max: `140` | Outer carton height in inches (alternative to height_cm). |
| `unit_weight_kg` | number | No | > `0`, max: `100` | Packaged unit weight in kilograms (alternative to unit_weight_lb). |
| `unit_weight_lb` | number | No | > `0`, max: `220` | Packaged unit weight in pounds (alternative to unit_weight_kg). |
| `channels` | array<enum (`amazon_fba_us`, `ups_ground`, `fedex_ground`)> | No | default: `["amazon_fba_us","ups_ground","fedex_ground"]`, minItems: `1`, maxItems: `3` | Fulfillment channels to evaluate (e.g., amazon_fba, ups_ground, fedex_ground). |
| `unit_price_usd` | number | No | default: `25`, > `0`, max: `50000` | US retail price in USD (used for Amazon FBA low-price tier eligibility). |
| `zone` | enum (`2`, `3_4`, `5_6`, `7_8`) | No | default: `"5_6"` | Contiguous-US ground shipping zone band: 2, 3_4, 5_6, or 7_8. |
| `ground_zone` | integer | No | min: `2`, max: `8` | Exact contiguous US Ground zone. Overrides zone. Otherwise compare the lower saving across the zone band. |
| `ground_residential` | boolean | No | — | UPS residential or FedEx Home Delivery. Commercial by default. |
| `merchant_quotes` | array<object ({ channel, current_fee_usd, target_fee_usd, target_outer_mm })> \| object ({ sku, as_of, designs_csv, rates_csv }) | No | — | All-in USD per unit. Supply one quote per channel, or paired design and rate exports to price a shared box across channel volumes. |
| `annual_units` | integer | No | default: `10000`, min: `1`, max: `50000000` | Expected annual unit volume for total savings and tooling payback calculation. |
| `tolerance_mm` | number | No | default: `2`, min: `0`, max: `25` | Manufacturing/bulge tolerance margin in millimeters to protect against tier drift. |
| `min_inner_mm` | object ({ length, width, height }) | No | — | Minimum required inner cavity dimensions { length, width, height } in millimeters. |
| `wall_thickness_mm` | number | No | min: `0`, max: `25` | Per side. Supply min_inner_mm in original axis order. |
| `carton_change_usd_per_unit` | number | No | default: `0`, min: `0`, max: `50000` | Incremental per-unit carton material cost delta in USD after resizing. |
| `tooling_cost_usd` | number | No | default: `0`, min: `0`, max: `100000000` | One-time die-cut or mold tooling cost in USD for payback-months calculation. |
| `include_fba_fuel_surcharge` | boolean | No | default: `true` | Set true to include FBA fuel/inflation surcharge adjustments where applicable. |
| `is_peak_season` | boolean | No | default: `false` | False models regular rates. True models Dec 19, 2026 peak rates for the full quantity. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/packaging-fee-cliff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "length_cm": 44.5,
  "width_cm": 34,
  "height_cm": 20.8,
  "unit_weight_kg": 1.4,
  "channels": [
    "amazon_fba_us",
    "ups_ground",
    "fedex_ground"
  ],
  "unit_price_usd": 29.99,
  "zone": "5_6",
  "annual_units": 12000,
  "tolerance_mm": 2
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/packaging-fee-cliff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/packaging-fee-cliff` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_packaging_fee_cliff`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_packaging_fee_cliff",
    "arguments": {
      "length_cm": 44.5,
      "width_cm": 34,
      "height_cm": 20.8,
      "unit_weight_kg": 1.4,
      "channels": [
        "amazon_fba_us",
        "ups_ground",
        "fedex_ground"
      ],
      "unit_price_usd": 29.99,
      "zone": "5_6",
      "annual_units": 12000,
      "tolerance_mm": 2
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/packaging-fee-cliff` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Amazon FBA 2026 Size-Tier Millimeter Trim Optimizer](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/amazon-fba-2026-size-tier-millimeter-trim-optimizer) (`unitcostlab-meta-api`)
- [UPS & FedEx Ground 2026 AHS/LPS Surcharge Cliff Detector](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/ups-fedex-ground-2026-ahs-lps-surcharge-cliff-detector) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
