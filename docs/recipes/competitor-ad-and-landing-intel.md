# R03: Competitor Live Ad Library & Landing-Page Offer Drift Recipe

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/competitor-ad-and-landing-intel` · MCP `audit_competitor_ads_and_landing` · **20 credits (`$0.20`)** · Upstream Cost Cap `$0.0100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking long-running creatives, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Returns the current ad inventory, creative age, common hooks and verified landing-page mismatches. $0.20/call ($0 on errors). One snapshot cannot prove spend growth. HTTP 503 costs $0.

- **Domain**: Paid Media Intelligence & Conversion QA
- **Built For**: Performance marketers, DTC founders, CRO agencies & competitive intel agents
- **Latency Target**: 3–7s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/competitor-ad-and-landing-intel
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_or_domain` | string | yes | Competitor brand name or public domain to audit across live ad libraries (e.g. "ridge.com" or "Ridge Wallet"). |
| `country` | string | no | Two-letter ISO country code for live ad library filtering (default: US). |
| `platforms` | array | no | Ad libraries to query in parallel via Monid: meta, google, and/or tiktok (default: ["meta", "google"]). |
| `verify_landing_pages` | boolean | no | Set true to fetch up to 2 unique public ad landing pages and audit live price, stock, and promo drift. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `facebook_ads` | `anyapi:/facebook.ads_search` | Required | `$0.00075` | `albatross` | Meta Ad Library active creatives, start dates & landing URLs (locked route: albatross) |
| `google_ads_company` | `anyapi:/google_ads.company_ads` | Required | `$0.00039` | `armadillo` | Google Ads Transparency Center active creatives by advertiser domain (locked route: armadillo) |
| `tiktok_ads` | `anyapi:/tiktok.ad_library_search` | Optional | `$0.0008` | `lemur` | TikTok Commercial Content Library active ads by brand/query (locked route: lemur) |
| `google_ads_serp` | `litescrape:/google/ads` | Optional | `$0.00015` | `default` | Google SERP sponsored ads snapshot by query & location |

## Free Official Feeds & Local Engines

- SSRF-Guarded Public Landing-Page Fetcher
- Ad-to-Landing Price/Stock/Promo Drift Auditor

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_or_domain":"ridge.com","country":"US","platforms":["meta","google"],"verify_landing_pages":true}'
```

## Example Input

```json
{
  "brand_or_domain": "ridge.com",
  "country": "US",
  "platforms": [
    "meta",
    "google"
  ],
  "verify_landing_pages": true
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_competitor_ads_and_landing",
    "arguments": {
      "brand_or_domain": "ridge.com",
      "country": "US",
      "platforms": [
        "meta",
        "google"
      ],
      "verify_landing_pages": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
