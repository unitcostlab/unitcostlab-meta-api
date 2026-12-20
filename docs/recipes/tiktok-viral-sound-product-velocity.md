# R34: TikTok Viral Hashtag & Product Inflection Velocity Tracker

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/tiktok-viral-sound-product-velocity` · MCP `track_tiktok_viral_product_velocity` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when checking whether a TikTok product hashtag is accelerating into mainstream search demand or already plateauing. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict. $0.40/call ($0 on errors). Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing.

- **Domain**: Social Commerce & Trend Intelligence
- **Built For**: DTC founders, TikTok Shop merchandisers, and consumer trend analysts
- **Latency Target**: 6–22s live TikTok hashtag + Trends velocity
- **Portal Page**: https://api.unitcostlab.com/recipes/tiktok-viral-sound-product-velocity
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/tiktok-viral-sound-product-velocity`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/tiktok-viral-sound-product-velocity.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `hashtag` | string | yes | TikTok product or viral trend hashtag with or without leading # (e.g. "tiktokmademebuyit" or "ledfacemask"). |
| `product_keyword` | string | yes | Matching Google Trends consumer search keyword to measure off-platform spillover (e.g. "led face mask"). |
| `country` | string | no | Two-letter ISO market code for TikTok trending boards and Google Trends (default "US"). |
| `time_window` | string | no | TikTok trending hashtag ranking window: 7d, 30d or 90d (default "30d"). |
| `creator_handle` | string | no | Optional lead TikTok Shop creator handle (without @) pushing the trend. |
| `creator_user_id` | string | no | Optional numeric TikTok creator user_id to pull historical follower milestones via TikHub. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `tiktok_hashtag_posts` | `litescrape:/tiktok/search-hashtag` | Required | `$0.00015` | `default` | TikTok public hashtag post feed with views, likes, shares, author stats and sound metadata |
| `tiktok_trending_hashtags` | `everyinfra:/tiktok/trending_hashtags` | Required | `$0.000806` | `default` | TikTok market trending hashtags over 7d/30d/90d with rank, video count, views and daily trend curve |
| `google_trends_interest` | `everyinfra:/google_trends/interest_over_time` | Required | `$0.008806` | `default` | Google Trends 0-100 interest-over-time series for 1-5 keywords with country and time_window targeting |
| `tiktok_shop_creator` | `everyinfra:/tiktok/shop_creator` | Optional | `$0.000556` | `default` | TikTok Shop creator commerce profile: promoted products, units sold, average views & categories |
| `tikhub_creator_milestones` | `tikhub:/api/v1/tiktok/analytics/fetch_creator_info_and_milestones` | Optional | `$0.001` | `default` | TikHub TikTok creator follower/like totals and dated growth milestones by user_id |

## Free Official Feeds & Local Engines

- Deterministic post engagement dispersion & search spillover inflection detector

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/tiktok-viral-sound-product-velocity \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"hashtag":"ledfacemask","product_keyword":"led face mask","country":"US","time_window":"30d"}'
```

## Example Input

```json
{
  "hashtag": "ledfacemask",
  "product_keyword": "led face mask",
  "country": "US",
  "time_window": "30d"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "track_tiktok_viral_product_velocity",
    "arguments": {
      "hashtag": "ledfacemask",
      "product_keyword": "led face mask",
      "country": "US",
      "time_window": "30d"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
