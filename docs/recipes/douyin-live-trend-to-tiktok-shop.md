# R31: Douyin Live Breakout to TikTok Shop Arbitrage Scanner

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/douyin-live-trend-to-tiktok-shop` · MCP `scan_douyin_live_to_tiktok_shop` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when spotting China Douyin live-stream breakouts (抖音直播/1688选品) for TikTok Shop with 1688 FOB and US velocity. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict. $0.55/call ($0 on errors). Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits.

- **Domain**: Social Commerce & Cross-Border Sourcing
- **Built For**: TikTok Shop sellers, cross-border DTC buyers, and MCN sourcing leads
- **Latency Target**: 8–30s live CN-to-US social commerce fusion
- **Portal Page**: https://api.unitcostlab.com/recipes/douyin-live-trend-to-tiktok-shop
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/douyin-live-trend-to-tiktok-shop`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/douyin-live-trend-to-tiktok-shop.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `cn_keyword` | string | yes | Chinese Douyin live-commerce and 1688 search phrase (e.g. "磁吸充电宝" or "筋膜枪"). |
| `en_keyword` | string | yes | English overseas demand keyword for Google Trends velocity check (e.g. "magnetic power bank"). |
| `target_us_retail_usd` | number | no | Caller target in USD, used only for comparison with independently observed retail prices (default 29.99). |
| `target_country` | string | no | Two-letter lowercase ISO country code for Google Trends demand probe (default "us"). |
| `tiktok_creator_handle` | string | no | Optional TikTok Shop creator handle (without @) to benchmark live affiliate conversion capacity. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Douyin Live Commerce Products
- 1688 Wholesale Search
- Google Trends Search Interest
- Amazon Search Results
- Douyin Product Details
- TikTok Shop Creator Sales
- Google Shopping Listings

### Official, Public & Analytical Sources

- CNY-to-USD FX & landed gross-multiple arbitrage engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/douyin-live-trend-to-tiktok-shop \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"cn_keyword":"磁吸充电宝","en_keyword":"magnetic power bank","target_us_retail_usd":34.99,"target_country":"us"}'
```

## Example Input

```json
{
  "cn_keyword": "磁吸充电宝",
  "en_keyword": "magnetic power bank",
  "target_us_retail_usd": 34.99,
  "target_country": "us"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/douyin-live-trend-to-tiktok-shop/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_ALPHA_ARBITRAGE",
  "cn_keyword": "磁吸充电宝",
  "en_keyword": "magnetic power bank",
  "summary": "Illustrative sanitized R31 (Douyin→TikTok Arbitrage) sample report. Call /v1/recipes/douyin-live-trend-to-tiktok-shop for live data.",
  "douyin_live": {
    "live_products_found": 12,
    "median_live_price_cny": 49.99,
    "median_live_price_usd": 49.99,
    "top_product_id": "sample_top_product_id",
    "top_product_sold_count": 12,
    "top_shop_name": "sample_top_shop_name"
  },
  "factory_and_margin": {
    "offers_1688_found": 12,
    "median_1688_fob_usd": 49.99,
    "target_us_retail_usd": 49.99,
    "amazon_us_median_usd": 49.99,
    "estimated_gross_multiple": 15,
    "estimated_unit_margin_pct": 24.5
  },
  "overseas_momentum": {
    "google_trends_latest_index": 15,
    "google_trends_period_avg": 15,
    "trend_acceleration_ratio": 15,
    "tiktok_creator_sold_units": 12,
    "tiktok_creator_avg_views": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Douyin Live Commerce Products",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "1688 Wholesale Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CNY-to-USD FX & landed gross-multiple arbitrage engine",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R31",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R31-sample-001"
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
    "name": "scan_douyin_live_to_tiktok_shop",
    "arguments": {
      "cn_keyword": "磁吸充电宝",
      "en_keyword": "magnetic power bank",
      "target_us_retail_usd": 34.99,
      "target_country": "us"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
