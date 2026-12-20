# R30: US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-neighborhood-relocation-cost-index` · MCP `score_us_neighborhood_relocation_cost` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before moving to a US city or negotiating relocation to audit Zillow values, Homes.com rents, gas and AQI. Requires city_state and state_code (optional household_income_usd, property_type). Fuses Zillow values, Homes.com rents, Census income, AAA gas and IQAir into rent-burden % and a 0-100 score. $0.50/call ($0 on errors). Not for Airbnb investment underwriting, commercial leases, or non-US moves.

- **Domain**: Consumer Relocation & Household Affordability
- **Built For**: Relocating professionals, remote workers, HR mobility teams, and consumer agents
- **Latency Target**: 5–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/us-neighborhood-relocation-cost-index
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-neighborhood-relocation-cost-index`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-neighborhood-relocation-cost-index.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `city_state` | string | yes | Target US city and state for relocation underwriting (e.g. "Raleigh, NC", "Denver, CO"). |
| `state_code` | string | yes | Two-letter US state postal code for AAA metro fuel prices (e.g. "NC", "CO"). |
| `household_income_usd` | number | no | Optional gross annual household income in USD to compute your true rent-burden % and buy-vs-rent multiple. |
| `property_type` | string | no | Optional Homes.com rental property filter ("houses", "townhouses", or "condos"). |
| `iqair_state_slug` | string | no | Optional IQAir state slug (e.g. "north-carolina") to include live air-quality scoring. |
| `iqair_city_slug` | string | no | Optional IQAir city slug (e.g. "raleigh") paired with iqair_state_slug. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Zillow Neighborhood Housing Data
- Homes.com Rental Listings
- U.S. Census Bureau ACS Demographics
- AAA Metro Fuel Price Index
- IQAir City Air Quality Index

### Official, Public & Analytical Sources

- Deterministic 30%-rent-burden & household housing+commute fuel budget calculator

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-neighborhood-relocation-cost-index \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"city_state":"Raleigh, NC","state_code":"NC","household_income_usd":135000,"property_type":"houses"}'
```

## Example Input

```json
{
  "city_state": "Raleigh, NC",
  "state_code": "NC",
  "household_income_usd": 135000,
  "property_type": "houses"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-neighborhood-relocation-cost-index/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_LIVABILITY_AFFORDABLE",
  "location": "sample_location",
  "livability_affordability_score": 72,
  "summary": "Illustrative sanitized R30 (US Relocation Cost Index) sample report. Call /v1/recipes/us-neighborhood-relocation-cost-index for live data.",
  "housing_market": {
    "zillow_typical_home_usd": 49.99,
    "zillow_typical_rent_usd": 49.99,
    "homes_rental_listings_sampled": 12,
    "homes_median_rent_usd": 49.99,
    "home_price_to_income_multiple": 49.99,
    "rent_to_income_burden_pct": 24.5
  },
  "cost_and_environment": {
    "census_median_income_usd": 49.99,
    "aaa_metro_gas_regular_usd": 49.99,
    "aaa_matched_metro": "sample_aaa_matched_metro",
    "est_monthly_housing_plus_fuel_usd": 49.99,
    "iqair_aqi_us": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Zillow Neighborhood Housing Data",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Homes.com Rental Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic 30%-rent-burden & household housing+commute fuel budget calculator",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R30",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R30-sample-001"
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
    "name": "score_us_neighborhood_relocation_cost",
    "arguments": {
      "city_state": "Raleigh, NC",
      "state_code": "NC",
      "household_income_usd": 135000,
      "property_type": "houses"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
