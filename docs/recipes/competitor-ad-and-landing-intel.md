# R03: Competitor Live Ad Library & Landing-Page Offer Drift Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/competitor-ad-and-landing-intel` · MCP `audit_competitor_ads_and_landing` · **20 credits (`$0.20`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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
| `platforms` | array | no | Ad libraries to query in parallel: meta, google, and/or tiktok (default: ["meta", "google"]). |
| `verify_landing_pages` | boolean | no | Set true to fetch up to 2 unique public ad landing pages and audit live price, stock, and promo drift. |
| `previous_report_id` | string | no | Optional prior R03 report_id to compute delta changes in active ad volume and landing-page drift. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R03 snapshot for this brand. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Meta Ad Library
- Google Ads Transparency Center
- TikTok Ad Library
- Google Paid Search Ads

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/competitor-ad-and-landing-intel/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "AGGRESSIVE_SCALING_WITH_DRIFT",
  "summary": "Illustrative sanitized R03 (R03 Competitor Ads & Landing Audit) sample report. Call /v1/recipes/competitor-ad-and-landing-intel for live data.",
  "target": {
    "brand_or_domain": "ridge.com",
    "domain": "example.com",
    "country": "US",
    "platforms_queried": [
      "meta"
    ]
  },
  "channel_coverage": {
    "total_unique_ads": 12,
    "meta_active_ads": 12,
    "google_active_ads": 12,
    "tiktok_active_ads": 12,
    "longest_running_days": 12
  },
  "creative_themes": [
    {
      "angle": "sample_angle",
      "ads_count": 12
    }
  ],
  "top_longest_running_ads": [
    {
      "platform": "meta",
      "ad_id": "sample_ad_id",
      "headline": "sample_headline",
      "cta": "sample_cta",
      "landing_url": "https://example.com/public-evidence",
      "started_at": "sample_started_at",
      "active_days": 12,
      "hook_angles": [
        "sample_hook_angles_0"
      ]
    }
  ],
  "landing_page_audits": [
    {
      "landing_url": "https://example.com/public-evidence",
      "platform": "meta",
      "ad_headline": "sample_ad_headline",
      "http_status": 12,
      "verdict": "sample_verdict",
      "recommended_action": "sample_recommended_action",
      "conflict_count": 12,
      "critical_count": 12,
      "top_conflict_codes": [
        "sample_top_conflict_codes_0"
      ]
    }
  ],
  "coverage_gaps": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Meta Ad Library",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Ads Transparency Center",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SSRF-Guarded Public Landing-Page Fetcher",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R03",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R03-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
