# R36: Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/shopify-dtc-brand-xray` · MCP `xray_shopify_dtc_brand` · **60 credits (`$0.60`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when running a full competitive X-ray on a Shopify or DTC ecommerce brand across traffic, ads, tech stack, catalog and Trustpilot. Requires domain (optional brand_name, country). Fuses SimilarWeb, Meta/Google/TikTok ads, domain tech-stack detection, Trustpilot and /products.json into a growth & risk X-ray. $0.60/call ($0 on errors). Not for B2B SaaS account attack briefs or Amazon ASIN FBA fee modeling.

- **Domain**: DTC Ecommerce Intelligence
- **Built For**: DTC founders, ecommerce investors, ad agencies, and competitive intel analysts
- **Latency Target**: 8–24s live 7-source DTC brand X-ray
- **Portal Page**: https://api.unitcostlab.com/recipes/shopify-dtc-brand-xray
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/shopify-dtc-brand-xray`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/shopify-dtc-brand-xray.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Shopify or DTC brand root domain to X-ray (e.g. "allbirds.com" or "gymshark.com"). |
| `brand_name` | string | no | Optional brand name override for Meta and TikTok ad-library searches. |
| `country` | string | no | Two-letter ISO country code for active ad-library probes (default "US"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Similarweb Web Traffic
- Web Technology Stack Detection
- Meta Ad Library
- Trustpilot Business Review Summary
- Google Ads Transparency Center
- TikTok Ad Library
- Google Search Results

### Official, Public & Analytical Sources

- Public Shopify /products.json live SKU catalog probe

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/shopify-dtc-brand-xray \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"allbirds.com","brand_name":"Allbirds","country":"US"}'
```

## Example Input

```json
{
  "domain": "allbirds.com",
  "brand_name": "Allbirds",
  "country": "US"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/shopify-dtc-brand-xray/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "SCALING_OMNICHANNEL_WINNER",
  "domain": "allbirds.com",
  "brand_name": "Allbirds",
  "summary": "Illustrative sanitized R36 (Shopify DTC X-Ray) sample report. Call /v1/recipes/shopify-dtc-brand-xray for live data.",
  "traffic_and_ads": {
    "monthly_visits": 12,
    "global_rank": 12,
    "meta_active_ads": 12,
    "google_active_ads": 12,
    "tiktok_active_ads": 12,
    "total_active_ad_channels": 12
  },
  "store_and_stack": {
    "shopify_detected": false,
    "catalog_products_sampled": 12,
    "median_product_price_usd": 49.99,
    "detected_tech_count": 12,
    "top_stack_tools": [
      "sample_top_stack_tools_0"
    ]
  },
  "customer_trust": {
    "trustpilot_rating": 4.4,
    "trustpilot_reviews": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Similarweb Web Traffic",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Web Technology Stack Detection",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Public Shopify /products.json live SKU catalog probe",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R36",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R36-sample-001"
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
    "name": "xray_shopify_dtc_brand",
    "arguments": {
      "domain": "allbirds.com",
      "brand_name": "Allbirds",
      "country": "US"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **60 credits** (`$0.60` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
