# R62: Etsy Handmade Authenticity vs AliExpress/Temu/1688 Dropship Clone & Margin Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/etsy-handmade-vs-dropship-margin-audit` · MCP `audit_etsy_handmade_vs_dropship_margin` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing whether an Etsy handmade product is genuinely artisan or a 4x+ AliExpress, Temu, or 1688 dropship clone. Requires product_query (optional etsy_url, product_keyword_cn). Returns pack-normalized Etsy unit price, matched AliExpress/Temu/1688/Amazon medians, markup ratio, noise excluded, and dropship verdict. $0.40/call ($0 on errors). Excludes mismatched categories and cheap accessory noise to prevent false dropship flags.

- **Domain**: E-Commerce Authenticity, Marketplace Research & Sourcing Arbitrage
- **Built For**: Etsy sellers, boutique buyers, brand protection teams, and e-commerce researchers separating real handmade moats from 4x+ dropshipped clones
- **Latency Target**: 5–30s live Etsy × AliExpress × Temu × Amazon × optional 1688 unit-aligned scan
- **Portal Page**: https://api.unitcostlab.com/recipes/etsy-handmade-vs-dropship-margin-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/etsy-handmade-vs-dropship-margin-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/etsy-handmade-vs-dropship-margin-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `product_query` | string | yes | English Etsy product title or niche search query (e.g. "ceramic coffee mug", "leather minimalist wallet"). |
| `etsy_url` | string | no | Optional specific Etsy listing URL to audit its exact price and title against mass-market clones. |
| `product_keyword_cn` | string | no | Optional Chinese factory keyword to cross-check 1688 wholesale pricing. |
| `usd_cny_rate` | number | no | Optional explicit USD/CNY FX rate override. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Etsy Marketplace Search
- AliExpress Wholesale Search
- Etsy Product Listing Details
- Temu Factory-Direct Search
- 1688 Wholesale Search
- Amazon Search Results

### Official, Public & Analytical Sources

- ECB Frankfurter Live USD/CNY FX
- SKU Pack & Product-Type Alignment Kernel

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/etsy-handmade-vs-dropship-margin-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"product_query":"ceramic coffee mug","product_keyword_cn":"陶瓷马克杯"}'
```

## Example Input

```json
{
  "product_query": "ceramic coffee mug",
  "product_keyword_cn": "陶瓷马克杯"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/etsy-handmade-vs-dropship-margin-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "MASS_MARKET_DROPSHIP_DETECTED",
  "product_query": "ceramic coffee mug",
  "summary": "Illustrative sanitized R62 (Etsy Handmade vs Dropship) sample report. Call /v1/recipes/etsy-handmade-vs-dropship-margin-audit for live data.",
  "etsy_benchmark": {
    "etsy_listing_title": "sample_etsy_listing_title",
    "etsy_unit_price_usd": 49.99,
    "etsy_search_matches": 12,
    "etsy_median_unit_usd": 49.99
  },
  "mass_market_clone_scan": {
    "aliexpress_matched_count": 12,
    "aliexpress_median_unit_usd": 49.99,
    "temu_matched_count": 12,
    "temu_median_unit_usd": 49.99,
    "alibaba1688_matched_count": 12,
    "alibaba1688_median_unit_usd": 49.99,
    "amazon_matched_count": 12,
    "amazon_median_unit_usd": 49.99,
    "lowest_mass_market_unit_usd": 49.99,
    "etsy_to_wholesale_markup_ratio": 15,
    "excluded_mismatch_noise_count": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Etsy Marketplace Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "AliExpress Wholesale Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "ECB Frankfurter Live USD/CNY FX",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R62",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R62-sample-001"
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
    "name": "audit_etsy_handmade_vs_dropship_margin",
    "arguments": {
      "product_query": "ceramic coffee mug",
      "product_keyword_cn": "陶瓷马克杯"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
