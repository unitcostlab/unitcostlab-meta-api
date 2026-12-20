# #16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/unit-price-normalize) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/unit-price-normalize.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Funit-price-normalize/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/unit-price-normalize`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/unit-price-normalize` (`normalize_unit_prices`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/unit-price-normalize` (`v1.6.1`, `status: active`)  
> **Price:** `3 credits` (`$0.03` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** E-Commerce Comparison & Procurement Math  
> **Target Audience:** Shopping agents, grocery/CPG price trackers & B2B procurement workflows  
> **Latency Target:** <15ms deterministic / <2s live ECB FX · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when comparing 2–30 multi-pack or bulk offers across mixed weights, volumes, counts, currencies, and shipping to find the lowest landed unit price. Supply items (2–30 offers with price, pack size/unit, currency, optional purchase_target). Returns unit-price rankings and cheapest whole-pack order mix. $0.03/call ($0 on errors). Missing freight gives provisional lower bounds; uses European Central Bank FX (free at ecb.europa.eu).

**Tags:** `unit-price` `price-per-unit` `price-comparison` `unit-converter` `multipack-math` `shopping-agent` `currency-conversion` `ecommerce` `procurement` `grocery` `normalization`

## Supported Scenarios (7 Built-In Presets)

- **Compare Multi-Pack oz / g / lb Coffee Offers by Landed Unit Price ($0.03)** — Convert 12 oz + shipping, 2x500g twin pack, and 2 lb bulk bag into $/100g landed unit prices and detect sticker rank reversal.
- **Multi-Currency USD / EUR / GBP Standardized Unit Price Comparison** — Compare beverage bottles quoted in USD, EUR, and GBP across fl oz and liters with explicit FX rates to $/100ml.
- **Compare a twin pack in ounces against a metric import** — Apply declared exchange rates and shipping before ranking. Exclude missing freight and incompatible fluid measures.
- **Measure shrinkflation at an unchanged shelf price** — Compare two pack sizes for the same product and exclude a members-only price from the public unit-price change.
- **Deduplicate shopping search results by final seller** — Exclude repeated listings and used items before comparing delivered prices for the same model.
- **Check a monitor price match within the order window** — Calculate a same-item gap and check the supplied store policy. A lower price alone does not confirm refund eligibility.
- **Filter exact GTIN offers by delivery ZIP and availability** — Reject an unavailable variant and a cheaper offer for another postal code before ranking the live checkout snapshots.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `as_of_at` | string | No | format: `date-time` | UTC instant for offline quote replay. |
| `fx_date` | string | No | format: `date` | Caller FX publication day. Required on dated cross-currency quotes. |
| `checkout_filter` | object ({ product_key, condition, postal_code, purchasable, country_code }) | No | — | Match destination. Include country_code for orders. |
| `pack_history` | object ({ earlier, later, same_product }) | No | — | Compare the shelf unit price of two time-ordered offers. The earlier ID is historical evidence and cannot fill a purchase_target. |
| `price_match` | object ({ purchased_id, competitor_id, purchased_on, checked_on, policy }) | No | — | Requires checkout_filter. Compare one identical pack at both stores. Seller and elapsed days only. The receipt cannot fill a purchase_target. |
| `response_detail` | enum (`auto`, `full`) | No | default: `"auto"` | Auto keeps all ranks, order amounts and decisions within 12 KiB. Full includes every input label and diagnostic even for large batches. |
| `target_currency` | string | No | default: `"USD"` | Three-letter ISO currency code for normalized output comparisons (e.g., USD, EUR, GBP). |
| `target_unit` | enum (`auto`, `100g`, `kg`, `oz`, `lb`, `100ml`, ...) | No | default: `"auto"` | Target comparison unit: auto, 100g, kg, oz, lb, 100ml, l, fl_oz, count, m, or ft. |
| `purchase_target` | object ({ quantity, unit, max_excess_quantity }) | No | — | Minimum needed. Compare whole-pack orders from each offer separately, including a cheaper free-shipping order where available. US fl oz and US gallons. |
| `fx_rates_to_target` | object | No | — | Optional FX table mapping source ISO currency -> multiplier to target_currency (e.g. {"EUR": 1.08}). |
| `use_live_fx` | boolean | No | default: `false` | Fill missing rates from one ECB daily table. On a network outage, use Frankfurter v2 with provider ECB only. European Central Bank reference rates are free at https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml. UnitCostLab calculates conversions for comparison only. |
| `items` | array<object ({ shipping_unknown, member_only, checkout, id, title, ... }) \| string> | **Yes** | minItems: `2`, maxItems: `30` | Array of 2–30 offer objects containing label, price, currency, pack quantity/unit, and optional shipping/tax/stock. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/unit-price-normalize" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "target_currency": "USD",
  "target_unit": "100g",
  "purchase_target": {
    "quantity": 300,
    "unit": "g"
  },
  "items": [
    {
      "id": "sku-small-bag",
      "title": "Arabica Whole Bean Coffee 12 oz Bag",
      "merchant": "QuickMart",
      "price": 11.99,
      "shipping_cost": 4.99
    },
    {
      "id": "sku-twin-pack",
      "title": "Arabica Whole Bean Coffee 2 x 500g Twin Pack",
      "merchant": "RoastDirect",
      "price": 24.5,
      "shipping_cost": 0
    },
    {
      "id": "sku-bulk-2lb",
      "title": "Arabica Whole Bean Coffee 2 lb Value Bag",
      "merchant": "WarehouseClub",
      "price": 27.99,
      "shipping_cost": 0
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/unit-price-normalize` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/unit-price-normalize` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `normalize_unit_prices`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "normalize_unit_prices",
    "arguments": {
      "target_currency": "USD",
      "target_unit": "100g",
      "purchase_target": {
        "quantity": 300,
        "unit": "g"
      },
      "items": [
        {
          "id": "sku-small-bag",
          "title": "Arabica Whole Bean Coffee 12 oz Bag",
          "merchant": "QuickMart",
          "price": 11.99,
          "shipping_cost": 4.99
        },
        {
          "id": "sku-twin-pack",
          "title": "Arabica Whole Bean Coffee 2 x 500g Twin Pack",
          "merchant": "RoastDirect",
          "price": 24.5,
          "shipping_cost": 0
        },
        {
          "id": "sku-bulk-2lb",
          "title": "Arabica Whole Bean Coffee 2 lb Value Bag",
          "merchant": "WarehouseClub",
          "price": 27.99,
          "shipping_cost": 0
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/unit-price-normalize` request without an API key to receive an `HTTP 402` quote for **$0.03 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Compare Multi-Pack oz / g / lb Coffee by Landed Unit Price](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/compare-multi-pack-oz-g-lb-coffee-by-landed-unit-price) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `3 credits` (`$0.03`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
