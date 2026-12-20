# R10: Local Storefront Reputation, Hours & Review Inflection

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/local-storefront-reputation` · MCP `local_storefront_reputation` · **15 credits (`$0.15`)** · Upstream Cost Cap `$0.0050` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id and either yelp_place_id or official_url, business_name and target_date for the same branch. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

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
| `place_id` | string | yes | Exact Google Maps place ID for one branch, e.g. ChIJN1t_tDeuEmsRUsoyG83frY4. Do not send URLs or names. |
| `yelp_place_id` | string | no | Encoded Yelp business ID for the same branch. Supply this or the official website, venue name and visit date for a second source. |
| `official_url` | string | no | Optional official HTTPS page with JSON-LD hours. Requires business_name and target_date. |
| `business_name` | string | no | Exact venue name on the official page. Required with official_url. |
| `branch_id` | string | no | Optional branchCode or JSON-LD identifier to distinguish branches on official_url. |
| `target_date` | string | no | Local visit date in YYYY-MM-DD format. Required with official_url. |
| `country_code` | string | no | Two-letter ISO venue country for the holiday check. Defaults to US. |
| `subdivision_code` | string | no | Optional matching ISO region such as GB-ENG for a regional holiday calendar. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `google_maps_reviews` | `crawl4ai:/google/maps-reviews` | Required | `$0.00014` | `default` | Google Maps review sample for one place |
| `yelp_reviews` | `litescrape:/yelp/reviews` | Optional | `$0.00015` | `default` | Yelp local business customer reviews |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0050`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
