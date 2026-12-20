# R30: US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-neighborhood-relocation-cost-index` · MCP `score_us_neighborhood_relocation_cost` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `zillow_neighborhood` | `zillow:/get_neighborhood_data` | Required | `$0.02` | `default` | Zillow area ZHVI home-value index, 100-month rent index (ZORI) and sale-to-list market stats |
| `homes_for_rent` | `homes.com:/search_properties_for_rent` | Required | `$0.02` | `default` | Homes.com live US rental listings (up to 40/page) with rent, beds, baths and square footage by city |
| `census_query` | `censusdata.xyz:/query` | Required | `$0.01` | `default` | US Census Bureau ACS demographic query (income, population, rent, home value, commute, education) by geography |
| `aaa_gas_metro` | `aaa-gas-prices:/get_lowest_metro_prices` | Required | `$0.01` | `default` | AAA state metro regular/mid/premium/diesel gas prices sorted by lowest metro cost |
| `iqair_city` | `iqair:/get_city_air_quality` | Optional | `$0.01` | `default` | IQAir city AQI, PM2.5/pollutant concentrations, weather and health livability ratings |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
