# R09: US Retail Channel Arbitrage & Sourcing Benchmark

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/retail-channel-arbitrage` · MCP `retail_channel_arbitrage` · **20 credits (`$0.20`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping. Supply one UPC/GTIN, exact model number, or Amazon product URL. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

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
| `upc_or_model` | string | yes | One UPC/GTIN including check digit, exact alphanumeric model (e.g. fx-991CW), or official Amazon product URL. US retail only. |
| `hts_code` | string | no | Optional 10-digit US HTS for a China-origin scenario. Otherwise only unique local product hints qualify. |
| `quantity` | integer | no | Number of individual items to import for 1688 tiers and US customs fees. Defaults to 500. |
| `freight_usd` | number | no | Total ocean LCL freight in USD for the order. Required for a conditional FOB ceiling. |
| `target_margin_pct` | number | no | Target contribution as a percentage of the lowest matched unit ask. Defaults to 25%. |
| `selling_fee_pct` | number | no | Selling and payment fees as a percentage of revenue. Defaults to 15%. |
| `fulfillment_per_unit_usd` | number | no | USD fulfillment and other non-import costs per unit. Defaults to zero, so omitted costs reduce headroom. |
| `alibaba_1688_url` | string | no | Optional canonical https://detail.1688.com/offer/123456789.html product URL without query or fragment. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Amazon Search Results
- Amazon Product Catalog
- Walmart Marketplace Catalog
- Google Shopping Listings
- 1688 Wholesale Product Catalog
- Amazon Marketplace Offers

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/retail-channel-arbitrage/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "SPREAD_OBSERVED",
  "summary": "Illustrative sanitized R09 (R09 US Retail Arbitrage) sample report. Call /v1/recipes/retail-channel-arbitrage for live data.",
  "upc_or_model": "fx-991CW",
  "offers": [
    {
      "channel": "amazon",
      "merchant": "sample_merchant",
      "listing_id": "sample_listing_id",
      "title": "sample_title",
      "pack": 12,
      "price_usd": 49.99,
      "unit_usd": 49.99,
      "unit_with_shipping_usd": 49.99
    },
    {
      "channel": "amazon",
      "merchant": "sample_merchant",
      "listing_id": "sample_listing_id",
      "title": "sample_title",
      "pack": 12,
      "price_usd": 49.99,
      "unit_usd": 49.99,
      "unit_with_shipping_usd": 49.99
    }
  ],
  "retail_band": {
    "low_unit_usd": 49.99,
    "high_unit_usd": 49.99,
    "spread_usd": 49.99,
    "spread_pct_of_low": 24.5
  },
  "economics": {
    "quantity": 15,
    "selling_fee_pct": 24.5,
    "target_margin_pct": 24.5,
    "fulfillment_per_unit_usd": 49.99,
    "freight_usd": 49.99,
    "max_landed_unit_usd": 49.99,
    "cn_to_us": {
      "hts_code": "sample_hts_code",
      "basis": "caller",
      "schedule": "sample_schedule",
      "as_of": "sample_as_of",
      "duty_pct": 24.5,
      "max_unit_fob_usd": 49.99
    },
    "supplier": {
      "offer_id": "sample_offer_id",
      "min_quantity": 12,
      "unit_price": 49.99,
      "currency": "USD",
      "unit_usd": 49.99,
      "cny_per_usd": 49.99,
      "fx_date": "2026-12-20"
    },
    "headroom_vs_fob_ceiling_usd": 49.99,
    "net_spread_after_shipping_usd": 49.99,
    "net_spread_after_selling_fee_usd": 49.99
  },
  "data_freshness": {
    "oldest_retail_fetch": "2026-12-20T12:00:00.000Z",
    "cached_sources": 15
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Amazon Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Amazon Product Catalog",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Local USITC HTSUS 2026 and Chapter 99",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R09",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R09-sample-001"
  }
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
