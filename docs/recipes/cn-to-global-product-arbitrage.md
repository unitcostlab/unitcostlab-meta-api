# R16: China Viral Trend to Global Retail Arbitrage Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/cn-to-global-product-arbitrage` · MCP `scan_cn_to_global_product_arbitrage` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when scouting viral Chinese products on Xiaohongshu, Douyin Mall and 1688 for cross-border retail gaps on Walmart and Google Shopping. Requires cn_keyword (Chinese term) and en_keyword (English term). Fuses Xiaohongshu engagement, Douyin 30-day sales, 1688 wholesale quotes and overseas medians into an arbitrage multiple. $0.50/call ($0 on errors). Not for single-listing landed-cost audits or domestic spread checks.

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
| `fx_cny_per_usd` | number | no | CNY per USD exchange rate used to convert 1688/Douyin factory prices to USD (default 7.2). |
| `amazon_domain` | string | no | Target Amazon marketplace domain (default "amazon.com"). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `xiaohongshu_search` | `everyinfra:/xiaohongshu/search` | Required | `$0.005556` | `default` | Xiaohongshu trending notes search with likes, collects, comments and commercial tags |
| `alibaba1688_search` | `everyinfra:/alibaba1688/search` | Required | `$0.002778` | `default` | 1688 wholesale offers search capped to 1 block (20 rows) for factory price bands and MOQs |
| `amazon_search` | `litescrape:/amazon/search` | Required | `$0.00015` | `default` | Amazon search result page for keyword competition & price bands |
| `douyin_product_search` | `everyinfra:/douyin/product_search` | Optional | `$0.008` | `default` | Douyin Mall product search with CNY price, 30-day sales, review ratio and creator count |
| `walmart_search` | `litescrape:/walmart/search` | Optional | `$0.00015` | `default` | Walmart US search listings for retail channel price comparison |
| `google_shopping` | `litescrape:/google/shopping` | Optional | `$0.00015` | `default` | Google Shopping retail offer price bands |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
