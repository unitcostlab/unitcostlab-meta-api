# R35: Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/xiaohongshu-seeding-roi-audit` · MCP `audit_xiaohongshu_seeding_roi` · **45 credits (`$0.45`)** · Upstream Cost Cap `$0.0900` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing China Xiaohongshu seeding authenticity, store buyer reviews and Taobao/Tmall price-band leakage for a consumer product. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). Reports seeding, reviews and price gaps. Organic conversion requires attributed orders and impressions. $0.45/call ($0 on errors). Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling.

- **Domain**: China Consumer & Social Commerce Intel
- **Built For**: China consumer brands, Xiaohongshu growth agencies, and retail investors
- **Latency Target**: 8–22s live Xiaohongshu × Taobao audit
- **Portal Page**: https://api.unitcostlab.com/recipes/xiaohongshu-seeding-roi-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/xiaohongshu-seeding-roi-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/xiaohongshu-seeding-roi-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `keyword` | string | yes | Chinese brand or product search term across Xiaohongshu notes, store SKUs and Taobao (e.g. "防晒霜" or "珀莱雅早C晚A"). |
| `product_id` | string | no | Optional 24-character Xiaohongshu store product ID to audit detail and buyer reviews directly. |
| `tmall_only` | boolean | no | Set true to restrict Taobao price-band comparison to official Tmall flagship listings (up to 10 results). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `xiaohongshu_search` | `everyinfra:/xiaohongshu/search` | Required | `$0.005556` | `default` | Xiaohongshu trending notes search with likes, collects, comments and commercial tags |
| `xiaohongshu_product_search` | `everyinfra:/xiaohongshu/product_search` | Required | `$0.005556` | `default` | Xiaohongshu store SKU search returning 24-char product IDs, CNY price, sold count and shop names |
| `taobao_search` | `everyinfra:/taobao/search` | Required | `$0.0135` | `default` | Taobao/Tmall listings search capped to 20 rows with CNY price, Tmall badge, location and sales |
| `google_search` | `litescrape:/google/search` | Required | `$0.00015` | `default` | Google organic SERP top results & rank positions |
| `xiaohongshu_product_detail` | `everyinfra:/xiaohongshu/product_detail` | Optional | `$0.005556` | `default` | Xiaohongshu store SKU detail: price vs original price, sold count, stock and shop rating/followers |
| `xiaohongshu_reviews` | `everyinfra:/xiaohongshu/reviews` | Optional | `$0.005556` | `default` | Xiaohongshu store buyer reviews (up to 20/page) with 5-star, service/logistics ratings and tags |

## Free Official Feeds & Local Engines

- Sponsored-note ratio detector, buyer-review sentiment & Taobao price-premium engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/xiaohongshu-seeding-roi-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"keyword":"物理防晒霜","tmall_only":false}'
```

## Example Input

```json
{
  "keyword": "物理防晒霜",
  "tmall_only": false
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_xiaohongshu_seeding_roi",
    "arguments": {
      "keyword": "物理防晒霜",
      "tmall_only": false
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0900`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
