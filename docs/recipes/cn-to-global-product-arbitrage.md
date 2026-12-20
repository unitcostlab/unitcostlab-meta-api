# R16: China Viral Trend to Global Retail Arbitrage Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/cn-to-global-product-arbitrage` · MCP `scan_cn_to_global_product_arbitrage` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when scouting viral China products (小红书/抖音/1688跨境选品) for overseas supply gaps and retail-to-factory multiples. Requires cn_keyword (Chinese term) and en_keyword (English term). Fuses Xiaohongshu, Douyin, 1688 factory quotes and Amazon/Walmart overseas medians into a price multiple. $0.50/call ($0 on errors). Not for single-listing landed-cost audits or domestic spread checks.

- **Domain**: Cross-Border Product Discovery & Supply Arbitrage
- **Built For**: Cross-border sellers, sourcing directors, TikTok Shop brands, and product-scout agents
- **Latency Target**: 8–25s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/cn-to-global-product-arbitrage
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/cn-to-global-product-arbitrage`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/cn-to-global-product-arbitrage.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `cn_keyword` | string | yes | Chinese product or trend keyword (e.g. "磁吸支架" or "便携咖啡机") for Xiaohongshu, Douyin Mall and 1688 search. |
| `en_keyword` | string | yes | English global retail equivalent keyword (e.g. "magnetic phone stand") for Amazon, Walmart and Google Shopping. |
| `fx_cny_per_usd` | number | no | Optional CNY per USD exchange rate override; defaults to live ECB/Frankfurter daily reference rate (fallback 7.2). |
| `amazon_domain` | string | no | Target Amazon marketplace domain (default "amazon.com"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Xiaohongshu (RED) Content Search
- 1688 Wholesale Search
- Amazon Search Results
- Douyin Commerce Product Search
- Walmart Marketplace Catalog
- Google Shopping Listings

### Official, Public & Analytical Sources

- Deterministic CN-to-US retail-to-factory multiple and supply-gap scoring engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/cn-to-global-product-arbitrage \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"cn_keyword":"磁吸手机支架","en_keyword":"magnetic phone stand desk","fx_cny_per_usd":7.2,"amazon_domain":"amazon.com"}'
```

## Example Input

```json
{
  "cn_keyword": "磁吸手机支架",
  "en_keyword": "magnetic phone stand desk",
  "fx_cny_per_usd": 7.2,
  "amazon_domain": "amazon.com"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/cn-to-global-product-arbitrage/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_ARBITRAGE_OPPORTUNITY",
  "cn_keyword": "磁吸手机支架",
  "en_keyword": "magnetic phone stand desk",
  "summary": "Sanitized illustrative sample: Strong Xiaohongshu & Douyin velocity backed by $2.15 1688 factory median vs $29.99 Amazon US median yields a 13.9x retail-to-factory multiple.",
  "china_demand_and_supply": {
    "xiaohongshu_notes": 48,
    "xiaohongshu_total_engagement": 186400,
    "xiaohongshu_commercial_share_pct": 18.5,
    "douyin_products": 22,
    "douyin_median_cny": 39,
    "douyin_total_monthly_sales": 42800,
    "factory_1688_offers": 35,
    "factory_1688_median_usd": 2.15,
    "factory_1688_min_moq": 50
  },
  "global_retail_gap": {
    "amazon_results": 24,
    "amazon_median_usd": 29.99,
    "amazon_avg_rating": 4.3,
    "walmart_results": 16,
    "walmart_median_usd": 26.5,
    "google_shopping_median_usd": 28,
    "retail_to_factory_multiple": 13.95,
    "est_gross_margin_after_35pct_ops_pct": 57.8
  },
  "action_notes": [
    "Retail-to-factory multiple (13.95x) clears typical cross-border air/FBA buffer.",
    "Validate target ASIN dimensions and US patents before ordering initial 50-unit test lot."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for current 1688 and US retail medians."
  ],
  "sources": [
    {
      "source": "Xiaohongshu (RED) Content Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Douyin Mall Product Search",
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
      "source": "Amazon Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R16",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R16-sample-001"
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
    "name": "scan_cn_to_global_product_arbitrage",
    "arguments": {
      "cn_keyword": "磁吸手机支架",
      "en_keyword": "magnetic phone stand desk",
      "fx_cny_per_usd": 7.2,
      "amazon_domain": "amazon.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
