# R31: Douyin Live Breakout to TikTok Shop Arbitrage Scanner

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/douyin-live-trend-to-tiktok-shop` · MCP `scan_douyin_live_to_tiktok_shop` · **55 credits (`$0.55`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when spotting China Douyin live-stream breakout products to launch on TikTok Shop with 1688 costs and US search velocity. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict. $0.55/call ($0 on errors). Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `douyin_live_product_search` | `everyinfra:/douyin/live_product_search` | Required | `$0.000556` | `default` | Douyin live-stream product search capped to 3 rows with SKU, CNY price, shop ID and live room ID |
| `alibaba1688_search` | `everyinfra:/alibaba1688/search` | Required | `$0.002778` | `default` | 1688 wholesale offers search capped to 1 block (20 rows) for factory price bands and MOQs |
| `google_trends_interest` | `everyinfra:/google_trends/interest_over_time` | Required | `$0.008806` | `default` | Google Trends 0-100 interest-over-time series for 1-5 keywords with country and time_window targeting |
| `amazon_search` | `litescrape:/amazon/search` | Required | `$0.00015` | `default` | Amazon search result page for keyword competition & price bands |
| `douyin_product_detail` | `everyinfra:/douyin/product_detail` | Optional | `$0.008` | `default` | Douyin Mall product detail by numeric product_id: discount price, sold count, shop name and variants |
| `tiktok_shop_creator` | `everyinfra:/tiktok/shop_creator` | Optional | `$0.000556` | `default` | TikTok Shop creator commerce profile: promoted products, units sold, average views & categories |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
