# R35: Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/xiaohongshu-seeding-roi-audit` · MCP `audit_xiaohongshu_seeding_roi` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing Xiaohongshu seeding ROI (小红书种草/淘宝比价), store buyer reviews and Taobao/Tmall price-band leakage. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). Returns seeding ratio, store review pain points, Taobao/Tmall price-band leakage and ROI verdict. $0.45/call ($0 on errors). Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling.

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Xiaohongshu (RED) Content Search
- Xiaohongshu (RED) Product Listings
- Taobao Marketplace Search
- Google Search Results
- Xiaohongshu (RED) Product Details
- Xiaohongshu (RED) Buyer Reviews

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/xiaohongshu-seeding-roi-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ORGANIC_HIGH_CONVERSION",
  "keyword": "物理防晒霜",
  "summary": "Illustrative sanitized R35 (Xiaohongshu Seeding ROI) sample report. Call /v1/recipes/xiaohongshu-seeding-roi-audit for live data.",
  "seeding_authenticity": {
    "notes_sampled": 12,
    "suspected_sponsored_notes": 12,
    "sponsored_note_ratio_pct": 24.5,
    "median_note_likes": 12,
    "off_platform_results_found": 12,
    "off_platform_backlash_hits": 12
  },
  "xhs_store_and_reviews": {
    "store_skus_found": 12,
    "inspected_product_id": "sample_inspected_product_id",
    "xhs_median_price_cny": 49.99,
    "inspected_sold_count": 12,
    "attributed_organic_conversion_pct": 24.5,
    "reviews_sampled": 12,
    "avg_review_rating": 4.4,
    "negative_review_ratio_pct": 24.5
  },
  "taobao_benchmark": {
    "taobao_listings_found": 12,
    "taobao_median_price_cny": 49.99,
    "xhs_vs_taobao_premium_pct": 24.5
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Xiaohongshu (RED) Content Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Xiaohongshu (RED) Product Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Sponsored-note ratio detector, buyer-review sentiment & Taobao price-premium engine",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R35",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R35-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
