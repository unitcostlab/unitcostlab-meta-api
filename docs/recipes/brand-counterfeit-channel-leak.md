# R33: Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/brand-counterfeit-channel-leak` · MCP `detect_brand_channel_price_leak` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing a brand SKU for MAP violations, unauthorized sellers, gray-market cuts and 1688 leaks. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available. $0.50/call ($0 on errors). For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.

- **Domain**: Brand Protection & Channel Compliance
- **Built For**: DTC brand operators, MAP enforcement leads, and IP counsel
- **Latency Target**: 6–22s 6-channel MAP & wholesale leak scan
- **Portal Page**: https://api.unitcostlab.com/recipes/brand-counterfeit-channel-leak
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/brand-counterfeit-channel-leak.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_name` | string | yes | Official brand name to audit for MAP policy enforcement and unauthorized sellers (e.g. "Stanley"). |
| `product_query` | string | yes | Specific SKU name or model string to scan for MAP violations (e.g. "Stanley Quencher 40oz"). |
| `map_price_usd` | number | yes | Authorized Minimum Advertised Price (MAP) in USD used to compute channel undercut severity. |
| `asin` | string | no | Optional 10-character Amazon US ASIN or Amazon product URL to pull live BuyBox and third-party seller offer counts. |
| `cn_wholesale_query` | string | no | Optional Chinese 1688 search keyword to check for unauthorized factory overruns or knockoffs. |
| `previous_report_id` | string | no | Optional prior R33 report_id to compute delta changes in MAP violations and worst undercut. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R33 snapshot for this brand/SKU. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Brand Authorized Catalog Index
- Walmart Marketplace Catalog
- eBay Active Listings
- Google Shopping Listings
- 1688 Wholesale Search
- Amazon Marketplace Offers
- Amazon Search Results

### Official, Public & Analytical Sources

- Deterministic MAP undercut deviation & gray-market leakage scorer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/brand-counterfeit-channel-leak \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_name":"Stanley","product_query":"Stanley Quencher H2.0 40oz","map_price_usd":45,"cn_wholesale_query":"史丹利 保温杯 40oz"}'
```

## Example Input

```json
{
  "brand_name": "Stanley",
  "product_query": "Stanley Quencher H2.0 40oz",
  "map_price_usd": 45,
  "cn_wholesale_query": "史丹利 保温杯 40oz"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/brand-counterfeit-channel-leak/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "SEVERE_MAP_AND_GRAY_MARKET_LEAK",
  "brand_name": "Stanley",
  "map_price_usd": 49.99,
  "summary": "Illustrative sanitized R33 (Brand MAP & Leak Audit) sample report. Call /v1/recipes/brand-counterfeit-channel-leak for live data.",
  "brand_registry": {
    "channel3_brand_id": "sample_channel3_brand_id",
    "channel3_canonical_name": "sample_channel3_canonical_name",
    "amazon_third_party_sellers": 12
  },
  "leak_metrics": {
    "channels_with_data": 12,
    "total_map_violations": 12,
    "non_new_below_map": 12,
    "worst_undercut_channel": "sample_worst_undercut_channel",
    "worst_undercut_price_usd": 49.99,
    "worst_undercut_pct": 24.5,
    "wholesale_1688_matches": 12
  },
  "channel_matrix": [
    {
      "channel": "amazon",
      "listings_checked": 12,
      "lowest_price_usd": 49.99,
      "median_price_usd": 49.99,
      "sku_matches": 12,
      "unauthorized_undercuts": 12,
      "map_violations": 12,
      "max_undercut_pct": 24.5
    }
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Brand Authorized Catalog Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Walmart Marketplace Catalog",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic MAP undercut deviation & gray-market leakage scorer",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R33",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R33-sample-001"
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
    "name": "detect_brand_channel_price_leak",
    "arguments": {
      "brand_name": "Stanley",
      "product_query": "Stanley Quencher H2.0 40oz",
      "map_price_usd": 45,
      "cn_wholesale_query": "史丹利 保温杯 40oz"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
