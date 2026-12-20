# R36: Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/shopify-dtc-brand-xray` · MCP `xray_shopify_dtc_brand` · **60 credits (`$0.60`)** · Upstream Cost Cap `$0.1200` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when running a full competitive X-ray on a Shopify or DTC ecommerce brand across traffic, ads, tech stack, catalog and Trustpilot. Requires domain (optional brand_name, country). Fuses SimilarWeb, Meta/Google/TikTok ads, DataForSEO tech stack, Trustpilot and /products.json into a growth & risk X-ray. $0.60/call ($0 on errors). Not for B2B SaaS account attack briefs or Amazon ASIN FBA fee modeling.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `dataforseo_domain_tech` | `dataforseo:/domain/domain-technologies` | Required | `$0.012` | `default` | DataForSEO detected domain technology stack tree (CMS, analytics, CRM, CDN, ecommerce, ads) |
| `facebook_ads` | `anyapi:/facebook.ads_search` | Required | `$0.00075` | `albatross` | Meta Ad Library active creatives, start dates & landing URLs (locked route: albatross) |
| `trustpilot_review_summary` | `trustpilot:/get_company_review_summary` | Required | `$0.05` | `default` | Trustpilot company rating breakdown, review topics, AI complaint summary and recent review texts |
| `google_ads_company` | `anyapi:/google_ads.company_ads` | Optional | `$0.00039` | `armadillo` | Google Ads Transparency Center active creatives by advertiser domain (locked route: armadillo) |
| `tiktok_ads` | `anyapi:/tiktok.ad_library_search` | Optional | `$0.0008` | `lemur` | TikTok Commercial Content Library active ads by brand/query (locked route: lemur) |
| `google_search` | `litescrape:/google/search` | Optional | `$0.00015` | `default` | Google organic SERP top results & rank positions |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1200`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
