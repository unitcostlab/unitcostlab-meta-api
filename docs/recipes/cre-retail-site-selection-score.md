# R21: Commercial Retail Site Selection & Demographic Underwriting

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/cre-retail-site-selection-score` · MCP `score_cre_retail_site_selection` · **85 credits (`$0.85`)** · Upstream Cost Cap `$0.1800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `crexi_search` | `everyinfra:/crexi/search` | Required | `$0.001389` | `default` | Crexi commercial retail/office sale & lease comparables capped to 1 block (20 rows) by state/type |
| `census_query` | `censusdata.xyz:/query` | Required | `$0.01` | `default` | US Census Bureau ACS demographic query (income, population, rent, home value, commute, education) by geography |
| `zillow_neighborhood` | `zillow:/get_neighborhood_data` | Required | `$0.02` | `default` | Zillow area ZHVI home-value index, 100-month rent index (ZORI) and sale-to-list market stats |
| `crexi_property_detail` | `everyinfra:/crexi/property_detail` | Optional | `$0.001389` | `default` | Crexi commercial real estate listing detail: asking price, subtypes, tenancy, occupancy and location |
| `google_maps_reviews` | `crawl4ai:/google/maps-reviews` | Optional | `$0.00014` | `default` | Google Maps review sample for one place |
| `iqair_city` | `iqair:/get_city_air_quality` | Optional | `$0.01` | `default` | IQAir city AQI, PM2.5/pollutant concentrations, weather and health livability ratings |
| `homes_for_rent` | `homes.com:/search_properties_for_rent` | Optional | `$0.02` | `default` | Homes.com live US rental listings (up to 40/page) with rent, beds, baths and square footage by city |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
