# R06: Mobile App Release, Crash & Review Triage

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/app-release-review-triage` · MCP `app_release_review_triage` · **15 credits (`$0.15`)** · Upstream Cost Cap `$0.0050` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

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
| `app_id` | string | yes | Numeric Apple App Store ID as a string, e.g. 570060128. Required even for a cross-store comparison. |
| `country` | string | no | Two-letter ISO storefront country for both stores, e.g. us or gb. Defaults to us. |
| `google_play_id` | string | no | Optional matching Android package ID, e.g. com.duolingo. Omit for Apple only. Never inferred from an iOS ID. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `app_store_reviews` | `litescrape:/app-store/reviews` | Required | `$0.00015` | `default` | Recent App Store reviews for one storefront and app ID |
| `app_store_product` | `litescrape:/app-store/product` | Optional | `$0.00015` | `default` | Apple App Store product details & version metadata |
| `google_play_product` | `litescrape:/google-play/product` | Optional | `$0.00015` | `default` | Google Play product details & install metadata |
| `google_play_reviews` | `litescrape:/google-play/reviews` | Optional | `$0.00015` | `default` | Google Play recent customer reviews |
| `dataforseo_app_store_reviews` | `dataforseo:/app-store/app-reviews` | Optional | `$0.0015` | `default` | DataForSEO Apple App Store user reviews by app_id (stable cross-provider failover for litescrape) |
| `dataforseo_google_play_reviews` | `dataforseo:/google-play/app-reviews` | Optional | `$0.0015` | `default` | DataForSEO Google Play user reviews by app_id (stable cross-provider failover for litescrape) |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0050`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
