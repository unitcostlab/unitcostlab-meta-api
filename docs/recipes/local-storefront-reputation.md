# R10: Local Storefront Reputation, Hours & Review Inflection

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/local-storefront-reputation` · MCP `local_storefront_reputation` · **15 credits (`$0.15`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id (or store_name + city) and optionally yelp_place_id or official_url + business_name + target_date. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

- **Domain**: Local business operations
- **Built For**: Branch managers, local search teams and visit planners
- **Latency Target**: 10–18s live
- **Portal Page**: https://api.unitcostlab.com/recipes/local-storefront-reputation
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `place_id` | string | no | Exact Google Maps place ID for one branch, e.g. ChIJN1t_tDeuEmsRUsoyG83frY4. Supply place_id or store_name + city. |
| `store_name` | string | no | Storefront or venue name (e.g. "Blue Bottle Coffee") paired with city when Google Maps place_id is unknown. |
| `city` | string | no | City and optional state/country (e.g. "San Francisco, CA") required when using store_name instead of place_id. |
| `yelp_place_id` | string | no | Encoded Yelp business ID for the same branch. Supply this or the official website, venue name and visit date for a second source. |
| `official_url` | string | no | Optional official HTTPS page with JSON-LD hours. Requires business_name and target_date. |
| `business_name` | string | no | Exact venue name on the official page. Required with official_url. |
| `branch_id` | string | no | Optional branchCode or JSON-LD identifier to distinguish branches on official_url. |
| `target_date` | string | no | Local visit date in YYYY-MM-DD format. Required with official_url. |
| `country_code` | string | no | Two-letter ISO venue country for the holiday check. Defaults to US. |
| `subdivision_code` | string | no | Optional matching ISO region such as GB-ENG for a regional holiday calendar. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Maps Business Reviews
- Yelp Business Reviews

### Official, Public & Analytical Sources

- Official branch website JSON-LD
- Public holiday calendars via local-hours-holiday-check

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/local-storefront-reputation \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"place_id":"ChIJaXQRs6lZwokRY6EFpJnhNNE","business_name":"Empire State Building","official_url":"https://www.esbnyc.com/visit","target_date":"2027-01-01","country_code":"US"}'
```

## Example Input

```json
{
  "place_id": "ChIJaXQRs6lZwokRY6EFpJnhNNE",
  "business_name": "Empire State Building",
  "official_url": "https://www.esbnyc.com/visit",
  "target_date": "2027-01-01",
  "country_code": "US"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/local-storefront-reputation/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "REVIEW_SPIKE",
  "summary": "Illustrative sanitized R10 (R10 Local Storefront Reputation) sample report. Call /v1/recipes/local-storefront-reputation for live data.",
  "google_maps": {
    "place_id": "ChIJaXQRs6lZwokRY6EFpJnhNNE",
    "reviews": 12,
    "excluded": 12,
    "undated": 12,
    "mean_stars": 15,
    "low_stars": 12,
    "replies_known": 12,
    "replies": 12,
    "reply_rate_pct": 24.5,
    "unanswered_low_stars": 12,
    "complaints": {
      "service": 12,
      "wait": 12,
      "hours": 12,
      "billing": 12
    },
    "recent": {
      "first_day": "sample_first_day",
      "last_day": "sample_last_day",
      "count": 12,
      "mean_stars": 15,
      "low_star_pct": 24.5,
      "replies_known": 12,
      "reply_rate_pct": 24.5
    },
    "earlier": {
      "first_day": "sample_first_day",
      "last_day": "sample_last_day",
      "count": 12,
      "mean_stars": 15,
      "low_star_pct": 24.5,
      "replies_known": 12,
      "reply_rate_pct": 24.5
    },
    "low_star_change_pp": 15
  },
  "yelp": {
    "place_id": "ChIJaXQRs6lZwokRY6EFpJnhNNE",
    "reviews": 12,
    "excluded": 12,
    "undated": 12,
    "mean_stars": 15,
    "low_stars": 12,
    "replies_known": 12,
    "replies": 12,
    "reply_rate_pct": 24.5,
    "unanswered_low_stars": 12,
    "complaints": {
      "service": 12,
      "wait": 12,
      "hours": 12,
      "billing": 12
    },
    "recent": {
      "first_day": "sample_first_day",
      "last_day": "sample_last_day",
      "count": 12,
      "mean_stars": 15,
      "low_star_pct": 24.5,
      "replies_known": 12,
      "reply_rate_pct": 24.5
    },
    "earlier": {
      "first_day": "sample_first_day",
      "last_day": "sample_last_day",
      "count": 12,
      "mean_stars": 15,
      "low_star_pct": 24.5,
      "replies_known": 12,
      "reply_rate_pct": 24.5
    },
    "low_star_change_pp": 15
  },
  "hours": {
    "target_date": "2027-01-01",
    "official_window": "sample_official_window",
    "verdict": "sample_verdict",
    "holiday": "sample_holiday",
    "holiday_risk": false,
    "calendar_coverage": "sample_calendar_coverage",
    "action": "sample_action",
    "reasons": [
      "sample_reasons_0"
    ],
    "calendar_attribution": "sample_calendar_attribution"
  },
  "data_freshness": {
    "google_fetched_at": "2026-12-20T12:00:00.000Z",
    "yelp_fetched_at": "2026-12-20T12:00:00.000Z",
    "calendar_cached": false
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Google Maps Business Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Yelp Business Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Official branch website JSON-LD",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R10",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R10-sample-001"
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
    "name": "local_storefront_reputation",
    "arguments": {
      "place_id": "ChIJaXQRs6lZwokRY6EFpJnhNNE",
      "business_name": "Empire State Building",
      "official_url": "https://www.esbnyc.com/visit",
      "target_date": "2027-01-01",
      "country_code": "US"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **15 credits** (`$0.15` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
