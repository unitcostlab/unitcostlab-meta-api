# R06: Mobile App Release, Crash & Review Triage

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/app-release-review-triage` · MCP `app_release_review_triage` · **15 credits (`$0.15`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id or app_name, and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

- **Domain**: Mobile release quality
- **Built For**: Mobile QA, product and app store operations teams
- **Latency Target**: 5–15s live
- **Portal Page**: https://api.unitcostlab.com/recipes/app-release-review-triage
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/app-release-review-triage`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `app_id` | string | no | Numeric Apple App Store ID as a string, e.g. 570060128. Supply app_id or app_name. |
| `app_name` | string | no | Human-readable iOS app name (e.g. "Duolingo") auto-resolved via Apple iTunes Search when app_id is omitted. |
| `country` | string | no | Two-letter ISO storefront country for both stores, e.g. us or gb. Defaults to us. |
| `google_play_id` | string | no | Optional matching Android package ID, e.g. com.duolingo. Omit for Apple only. Never inferred from an iOS ID. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Apple App Store Reviews
- Apple App Store Listing
- Google Play Store Listing
- Google Play Store Reviews

### Official, Public & Analytical Sources

- Apple iTunes Lookup
- Version-specific rating and complaint counts

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/app-release-review-triage \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"app_id":"570060128","country":"us","google_play_id":"com.duolingo"}'
```

## Example Input

```json
{
  "app_id": "570060128",
  "country": "us",
  "google_play_id": "com.duolingo"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/app-release-review-triage/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "INVESTIGATE_RELEASE",
  "summary": "Illustrative sanitized R06 (R06 App Release Review Triage) sample report. Call /v1/recipes/app-release-review-triage for live data.",
  "country": "us",
  "ios": {
    "id": "sample_id",
    "current_version": "sample_current_version",
    "previous_version": "sample_previous_version",
    "current": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "previous": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "other_or_unknown": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "rating_delta": 4.4,
    "excluded": 12
  },
  "android": {
    "id": "sample_id",
    "current_version": "sample_current_version",
    "previous_version": "sample_previous_version",
    "current": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "previous": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "other_or_unknown": {
      "reviews": 12,
      "mean_stars": 15,
      "low_stars": 12,
      "crash_mentions": 12,
      "billing_mentions": 12
    },
    "rating_delta": 4.4,
    "excluded": 12
  },
  "data_freshness": {
    "apple_lookup_version": "sample_apple_lookup_version",
    "app_store_version": "sample_app_store_version",
    "oldest_fetch": "2026-12-20T12:00:00.000Z",
    "sample": "sample_sample"
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Apple App Store Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Apple App Store Listing",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Apple iTunes Lookup",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R06",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R06-sample-001"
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
    "name": "app_release_review_triage",
    "arguments": {
      "app_id": "570060128",
      "country": "us",
      "google_play_id": "com.duolingo"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **15 credits** (`$0.15` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
