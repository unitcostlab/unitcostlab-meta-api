# #21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/wholesale-1688-moq-margin-room.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fwholesale-1688-moq-margin-room/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room` (`wholesale_1688_moq_margin_room`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/wholesale-1688-moq-margin-room` (`v1.6.0`, `status: active`)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Cross-border sourcing  
> **Target Audience:** Wholesale buyers and marketplace operators  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Choose a same-SKU order under a landed cash budget and sales cap. Read decision.action, target units and break-even sales after freight, losses, commissions and returns. US quotes use the reverse FOB engine. Supply import costs for other markets.

**Tags:** `1688` `moq` `margin` `tiktok` `shopee` `amazon`

## Supported Scenarios (6 Built-In Presets)

- **Compare three 1688 tiers** — Compare cash committed and the quantity needed to recover each order.
- **TikTok Shop creator commission** — Check the margin left after referral commissions and refund allowance.
- **Shopee Malaysia settlement** — Convert MYR receipts and include seller-supplied local import charges.
- **AliExpress to Amazon unit spread** — Recheck single-unit resale after fulfillment, referral fees and cross-border freight.
- **Set a purchase ceiling after reserving display decks** — Reserve 20 of 100 licensed decks for store displays. Check whether selling the other 80 covers the order and earns the target margin.
- **Decide whether to ship refills on their own** — Check whether handling a single refill already consumes the proceeds after fees and returns. Use the result to decide whether to test a bundle.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `sku` | string | No | minLen: `1`, maxLen: `64` | — |
| `source` | enum (`1688`, `aliexpress`) | No | — | — |
| `channel` | enum (`direct`, `tiktok_shop`, `shopee`, `amazon`) | No | — | — |
| `market` | string | No | — | — |
| `shipping_mode` | enum (`express_air`, `air_freight`, `ocean_lcl`, `ocean_fcl`) | No | — | — |
| `quote_currency` | enum (`CNY`, `USD`) | No | — | — |
| `usd_per_quote_currency` | number | No | min: `0.000001`, max: `100` | — |
| `settlement_currency` | enum (`AED`, `AFN`, `ALL`, `AMD`, `ANG`, `AOA`, ...) | No | — | — |
| `usd_per_settlement_currency` | number | No | min: `0.000001`, max: `100` | — |
| `sale_price` | number | No | min: `0.01`, max: `1000000` | Realized price in settlement currency before the itemized fees. |
| `platform_pct` | number | No | min: `0`, max: `50` | — |
| `creator_pct` | number | No | min: `0`, max: `50` | — |
| `royalty_pct` | number | No | min: `0`, max: `50` | — |
| `returns_allowance_pct` | number | No | min: `0`, max: `30` | — |
| `ads_pct` | number | No | min: `0`, max: `70` | — |
| `fulfillment_usd` | number | No | min: `0`, max: `5000` | — |
| `target_margin_pct` | number | No | min: `1`, max: `85` | — |
| `sales_cap_units` | integer | No | min: `0`, max: `1000000` | Conservative units you expect to sell in the planning window. Unsold inventory has zero recovery value. |
| `landed_budget_usd` | number | No | min: `0`, max: `1000000000` | Cash available for the entire landed order, before proceeds from sales. |
| `us_duty_pct` | number | No | min: `0`, max: `200` | — |
| `us_chapter99` | boolean | No | — | — |
| `tiers` | array<object ({ sku, moq, sellable_units, unit_quote, origin_to_port_usd, ... })> | No | minItems: `1`, maxItems: `6` | List of items containing: `sku`, `moq`, `sellable_units`, `unit_quote`, `origin_to_port_usd`, `first_leg_usd`, `other_landed_usd`. |
| `purchase_files` | object ({ as_of, pack, offers_csv, freight_csv, settlements_csv, ... }) | No | — | Use instead of manual tiers, rates and fees. Supply SKU, source, market, shipping_mode, channel, target margin and landed budget. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "sku": "binder-A5-blue",
  "source": "1688",
  "channel": "direct",
  "market": "US",
  "shipping_mode": "air_freight",
  "quote_currency": "CNY",
  "usd_per_quote_currency": 0.14,
  "settlement_currency": "USD",
  "usd_per_settlement_currency": 1,
  "sale_price": 12,
  "platform_pct": 7,
  "creator_pct": 0,
  "royalty_pct": 5,
  "returns_allowance_pct": 6,
  "ads_pct": 8,
  "fulfillment_usd": 2.2,
  "target_margin_pct": 20,
  "us_duty_pct": 15,
  "us_chapter99": true,
  "tiers": [
    {
      "sku": "binder-A5-blue",
      "moq": 50,
      "sellable_units": 48,
      "unit_quote": 29,
      "origin_to_port_usd": 45,
      "first_leg_usd": 100,
      "other_landed_usd": 20
    },
    {
      "sku": "binder-A5-blue",
      "moq": 200,
      "sellable_units": 198,
      "unit_quote": 19,
      "origin_to_port_usd": 50,
      "first_leg_usd": 180,
      "other_landed_usd": 20
    },
    {
      "sku": "binder-A5-blue",
      "moq": 500,
      "sellable_units": 492,
      "unit_quote": 16,
      "origin_to_port_usd": 70,
      "first_leg_usd": 310,
      "other_landed_usd": 28
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/wholesale-1688-moq-margin-room` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `wholesale_1688_moq_margin_room`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "wholesale_1688_moq_margin_room",
    "arguments": {
      "sku": "binder-A5-blue",
      "source": "1688",
      "channel": "direct",
      "market": "US",
      "shipping_mode": "air_freight",
      "quote_currency": "CNY",
      "usd_per_quote_currency": 0.14,
      "settlement_currency": "USD",
      "usd_per_settlement_currency": 1,
      "sale_price": 12,
      "platform_pct": 7,
      "creator_pct": 0,
      "royalty_pct": 5,
      "returns_allowance_pct": 6,
      "ads_pct": 8,
      "fulfillment_usd": 2.2,
      "target_margin_pct": 20,
      "us_duty_pct": 15,
      "us_chapter99": true,
      "tiers": [
        {
          "sku": "binder-A5-blue",
          "moq": 50,
          "sellable_units": 48,
          "unit_quote": 29,
          "origin_to_port_usd": 45,
          "first_leg_usd": 100,
          "other_landed_usd": 20
        },
        {
          "sku": "binder-A5-blue",
          "moq": 200,
          "sellable_units": 198,
          "unit_quote": 19,
          "origin_to_port_usd": 50,
          "first_leg_usd": 180,
          "other_landed_usd": 20
        },
        {
          "sku": "binder-A5-blue",
          "moq": 500,
          "sellable_units": 492,
          "unit_quote": 16,
          "origin_to_port_usd": 70,
          "first_leg_usd": 310,
          "other_landed_usd": 28
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Compare three 1688 tiers](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/compare-three-1688-tiers) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
