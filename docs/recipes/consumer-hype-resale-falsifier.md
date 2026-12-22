# R65: Consumer Product Viral Hype vs Completed Resale Reality Falsifier

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/consumer-hype-resale-falsifier` · MCP `falsify_consumer_hype_vs_resale` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when testing whether viral consumer hardware buzz is durable demand or a resale-collapse bubble across US or CN markets. Requires product_keyword (optional market US/CN, retail_msrp_usd). Returns noise-filtered resale retention, condition-stratified Simpson check, hype d-prime/bias, and Manski bounds. $0.50/call ($0 on errors). Consumer resale and hype-falsification only; not grading or authentication.

- **Domain**: Consumer Hardware Demand Verification & Resale Value Intelligence
- **Built For**: Consumer investors, DTC product scouts, and resellers falsifying viral product hype against real completed secondary-market prices
- **Latency Target**: 5–24s live retail anchor × completed resale × social buzz & trends
- **Portal Page**: https://api.unitcostlab.com/recipes/consumer-hype-resale-falsifier
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/consumer-hype-resale-falsifier`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/consumer-hype-resale-falsifier.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `product_keyword` | string | yes | Consumer hardware or branded product name to audit (e.g. "Sony WH-1000XM5", "Apple Vision Pro", "Dyson Airwrap"). |
| `market` | string | no | Target consumer resale and social market: "US" (eBay/Amazon/Reddit/YouTube) or "CN" (JD/Bilibili/Zhihu/Xiaohongshu/Xianyu). |
| `product_keyword_cn` | string | no | Optional Chinese product keyword used when market is "CN" (defaults to product_keyword). |
| `retail_msrp_usd` | number | no | Optional known retail MSRP in USD (or local currency equivalent in CN mode) to anchor resale retention. |
| `include_xianyu_deep_scan` | boolean | no | Optional flag in CN mode to also query live second-hand Xianyu resale listings (slower live fetch). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- eBay US Completed Sold Listings
- Amazon Search Results
- eBay Secondary Resale Comps Feed
- Reddit Discussions
- YouTube Channel & Video Search
- Google Trends Search Interest
- Xianyu Secondhand Marketplace Listings
- JD.com Retail Catalog & Reviews
- Bilibili Video Review Metrics
- Zhihu Long-Form Owner Discussions
- Xiaohongshu (RED) Content Search

### Official, Public & Analytical Sources

- Deterministic Simpson stratification, Signal Detection (d-prime/c), and Manski bounds kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/consumer-hype-resale-falsifier \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"product_keyword":"Sony WH-1000XM5","market":"US","retail_msrp_usd":399}'
```

## Example Input

```json
{
  "product_keyword": "Sony WH-1000XM5",
  "market": "US",
  "retail_msrp_usd": 399
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/consumer-hype-resale-falsifier/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VERIFIED_DURABLE_DEMAND",
  "product_keyword": "Sony WH-1000XM5",
  "market": "US",
  "summary": "Illustrative sanitized R65 (Hype vs Resale Falsifier) sample report. Call /v1/recipes/consumer-hype-resale-falsifier for live data.",
  "resale_truth": {
    "retail_anchor_price": 49.99,
    "clean_sold_count": 12,
    "excluded_noise_listings": 12,
    "raw_pooled_median_resale": 15,
    "clean_median_resale": 15,
    "clean_retention_ratio_pct": 24.5,
    "manski_retention_lower_pct": 24.5,
    "manski_retention_upper_pct": 24.5,
    "highest_voi_missing_check": "sample_highest_voi_missing_chec"
  },
  "simpson_stratification": {
    "strata_count": 12,
    "simpson_reversal_detected": false,
    "pooled_delta_pct": 24.5,
    "standardized_delta_pct": 24.5,
    "condition_breakdown": [
      {
        "condition": "sample_condition",
        "count": 12,
        "median_price": 49.99,
        "retention_pct": 24.5
      }
    ]
  },
  "hype_signal_detection": {
    "social_posts_sampled": 12,
    "hype_positive_ratio_pct": 24.5,
    "regret_complaint_ratio_pct": 24.5,
    "trends_latest_index": 15,
    "trends_peak_ratio_pct": 24.5,
    "d_prime": 15,
    "criterion_c": 15,
    "bias_regime": "LIBERAL_HYPE_BIAS"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "eBay US Completed Sold Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Amazon Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic Simpson stratification, Signal Detection (d-prime/c), and Manski bounds kernels",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R65",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R65-sample-001"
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
    "name": "falsify_consumer_hype_vs_resale",
    "arguments": {
      "product_keyword": "Sony WH-1000XM5",
      "market": "US",
      "retail_msrp_usd": 399
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
