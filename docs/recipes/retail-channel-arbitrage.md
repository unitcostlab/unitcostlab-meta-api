# R09: US Retail Channel Arbitrage & Sourcing Benchmark

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/retail-channel-arbitrage` · MCP `retail_channel_arbitrage` · **20 credits (`$0.20`)** · Upstream Cost Cap `$0.0100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping. Supply one UPC or exact model number. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

- **Domain**: US retail price comparison
- **Built For**: Retail buyers, marketplace resellers and sourcing teams
- **Latency Target**: Two Amazon requests plus parallel US retail searches, optional 1688 quote
- **Portal Page**: https://api.unitcostlab.com/recipes/retail-channel-arbitrage
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `upc_or_model` | string | yes | One UPC/GTIN including check digit or exact alphanumeric model, e.g. fx-991CW. US retail only. |
| `hts_code` | string | no | Optional 10-digit US HTS for a China-origin scenario. Otherwise only unique local product hints qualify. |
| `quantity` | integer | no | Number of individual items to import for 1688 tiers and US customs fees. Defaults to 500. |
| `freight_usd` | number | no | Total ocean LCL freight in USD for the order. Required for a conditional FOB ceiling. |
| `target_margin_pct` | number | no | Target contribution as a percentage of the lowest matched unit ask. Defaults to 25%. |
| `selling_fee_pct` | number | no | Selling and payment fees as a percentage of revenue. Defaults to 15%. |
| `fulfillment_per_unit_usd` | number | no | USD fulfillment and other non-import costs per unit. Defaults to zero, so omitted costs reduce headroom. |
| `alibaba_1688_url` | string | no | Optional canonical https://detail.1688.com/offer/123456789.html product URL without query or fragment. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `amazon_search` | `litescrape:/amazon/search` | Required | `$0.00015` | `default` | Amazon search result page for keyword competition & price bands |
| `amazon_product` | `litescrape:/amazon/product` | Required | `$0.00015` | `default` | Amazon product details, price, rating, category, dimensions & weight by ASIN |
| `walmart_search` | `litescrape:/walmart/search` | Optional | `$0.00015` | `default` | Walmart US search listings for retail channel price comparison |
| `google_shopping` | `litescrape:/google/shopping` | Optional | `$0.00015` | `default` | Google Shopping retail offer price bands |
| `alibaba1688_detail` | `everyinfra:/alibaba1688/product_detail` | Optional | `$0.002444` | `default` | 1688 supplier product tier pricing, MOQ & specs by product URL |
| `amazon_offers` | `anyapi:/amazon.offers` | Optional | `$0.00085` | `badger` | Amazon live seller offers, BuyBox winner & FBA/FBM seller count (locked route: badger) |

## Free Official Feeds & Local Engines

- Local USITC HTSUS 2026 and Chapter 99
- ECB USD/CNY via Frankfurter when needed

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"upc_or_model":"fx-991CW"}'
```

## Example Input

```json
{
  "upc_or_model": "fx-991CW"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "retail_channel_arbitrage",
    "arguments": {
      "upc_or_model": "fx-991CW"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
