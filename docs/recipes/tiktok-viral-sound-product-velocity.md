# R34: TikTok Viral Hashtag & Product Inflection Velocity Tracker

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/tiktok-viral-sound-product-velocity` · MCP `track_tiktok_viral_product_velocity` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when checking if a TikTok product hashtag is accelerating into search demand or plateauing. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict. $0.40/call ($0 on errors). Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing.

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
| `creator_user_id` | string | no | Optional numeric TikTok creator user_id to pull historical follower milestones. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- TikTok Hashtag Posts
- TikTok Trending Hashtags
- Google Trends Search Interest
- TikTok Shop Creator Sales
- TikTok Creator Growth Milestones

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/tiktok-viral-sound-product-velocity/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "INFLECTION_BREAKOUT_NOW",
  "hashtag": "ledfacemask",
  "product_keyword": "led face mask",
  "summary": "Illustrative sanitized R34 (TikTok Viral Velocity) sample report. Call /v1/recipes/tiktok-viral-sound-product-velocity for live data.",
  "tiktok_velocity": {
    "hashtag_posts_sampled": 12,
    "median_post_views": 12,
    "median_engagement_rate_pct": 24.5,
    "in_market_trending_board": false,
    "trending_board_rank": 12,
    "trending_board_total_sampled": 12
  },
  "spillover_and_creator": {
    "google_trends_latest": 15,
    "google_trends_avg": 15,
    "google_trends_acceleration": 15,
    "creator_shop_units_sold": 12,
    "creator_milestones_count": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "TikTok Hashtag Posts",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "TikTok Trending Hashtags",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic post engagement dispersion & search spillover inflection detector",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R34",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R34-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
