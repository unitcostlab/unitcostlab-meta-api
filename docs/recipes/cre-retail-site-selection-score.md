# R21: Commercial Retail Site Selection & Demographic Underwriting

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/cre-retail-site-selection-score` · MCP `score_cre_retail_site_selection` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before signing a US commercial retail lease or buying a storefront to score Crexi comps and demographics. Requires city_state and state_code (optional annual_rent_usd, sqft). Fuses Crexi listings, Census income, Zillow wealth and IQAir into a 0-100 site score and breakeven target. $0.85/call ($0 on errors). Not for residential flips, zoning law, or non-US leases.

- **Domain**: Commercial Real Estate & Retail Expansion
- **Built For**: Franchise operators, retail expansion teams, CRE brokers, and SBA lenders
- **Latency Target**: 5–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/cre-retail-site-selection-score
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/cre-retail-site-selection-score`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/cre-retail-site-selection-score.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `city_state` | string | yes | Target US city and state for commercial retail site selection (e.g. "Austin, TX"). |
| `state_code` | string | yes | Two-letter US state postal code for Crexi commercial comparables (e.g. "TX"). |
| `retail_category` | string | no | Business concept or retail category for local competition checks (e.g. "specialty coffee", "pilates studio"). |
| `crexi_listing_url_or_id` | string | no | Optional Crexi numeric property ID or /properties/<ID> URL for direct commercial subject lookup. |
| `annual_rent_usd` | number | no | Optional quoted annual NNN/base lease cost in USD to test rent-to-income & breakeven load. |
| `sqft` | number | no | Optional retail space size in square feet to compute $/sqft rent vs local Crexi comps. |
| `iqair_state_slug` | string | no | Optional IQAir state slug (e.g. "texas") for foot-traffic environmental quality check. |
| `iqair_city_slug` | string | no | Optional IQAir city slug (e.g. "austin") paired with iqair_state_slug. |
| `google_maps_place_id` | string | no | Optional Google Maps place ID or URL of a nearby anchor/competitor storefront to audit local review volume and average rating. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Crexi Commercial Real Estate Comps
- U.S. Census Bureau ACS Demographics
- Zillow Neighborhood Housing Data
- Crexi Commercial Property Details
- Google Maps Business Reviews
- IQAir City Air Quality Index
- Homes.com Rental Listings

### Official, Public & Analytical Sources

- Deterministic retail rent-to-revenue (10% occupancy rule) breakeven engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/cre-retail-site-selection-score \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"city_state":"Austin, TX","state_code":"TX","retail_category":"specialty coffee","annual_rent_usd":96000,"sqft":1800}'
```

## Example Input

```json
{
  "city_state": "Austin, TX",
  "state_code": "TX",
  "retail_category": "specialty coffee",
  "annual_rent_usd": 96000,
  "sqft": 1800
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/cre-retail-site-selection-score/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_SITE",
  "location": "sample_location",
  "site_score_0_to_100": 72,
  "summary": "Illustrative sanitized R21 (CRE Retail Site Selection) sample report. Call /v1/recipes/cre-retail-site-selection-score for live data.",
  "commercial_comps": {
    "crexi_listings_sampled": 12,
    "median_asking_price_usd": 49.99,
    "median_rent_per_sqft_yr": 15,
    "median_sqft": 15,
    "subject_price_usd": 49.99,
    "subject_rent_per_sqft_yr": 15,
    "opportunity_zone_listings": 12
  },
  "demographics_and_area": {
    "median_household_income_usd": 49.99,
    "population_estimate": 12,
    "zillow_typical_home_value_usd": 49.99,
    "zillow_typical_rent_usd": 49.99,
    "home_value_yoy_pct": 24.5,
    "aqi_us": 12
  },
  "underwriting": {
    "rent_to_median_income_ratio": 15,
    "estimated_breakeven_monthly_revenue_usd": 49.99,
    "local_competitor_reviews_sampled": 12,
    "local_avg_rating": 4.4
  },
  "decision_boundaries": {
    "max_affordable_monthly_rent_usd": 49.99,
    "min_daily_customers_breakeven": 12,
    "max_rent_per_sqft_yr": 15
  },
  "stress_scenarios": [
    {
      "scenario": "traffic_minus_20pct",
      "occupancy_cost_pct": 24.5,
      "monthly_sales_needed_usd": 49.99,
      "verdict": "PASS"
    }
  ],
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Crexi Commercial Real Estate Comps",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "U.S. Census Bureau ACS Demographics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic retail rent-to-revenue (10% occupancy rule) breakeven engine",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R21",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R21-sample-001"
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
    "name": "score_cre_retail_site_selection",
    "arguments": {
      "city_state": "Austin, TX",
      "state_code": "TX",
      "retail_category": "specialty coffee",
      "annual_rent_usd": 96000,
      "sqft": 1800
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
