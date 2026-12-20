# R13: US Property STR vs LTR Cash-Flow Underwriting

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-str-vs-ltr-property-underwrite` · MCP `underwrite_us_str_vs_ltr_property` · **75 credits (`$0.75`)** · Upstream Cost Cap `$0.1500` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow. Requires numeric Zillow zpid and location (city/state or ZIP). Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy. $0.75/call ($0 on errors). Not for non-US properties, HOA bylaws legal review, or generic mortgage theory.

- **Domain**: US Real Estate & Short-Term Rental Investment
- **Built For**: Real estate investors, STR operators, acquisition analysts, and underwriting agents
- **Latency Target**: 5–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/us-str-vs-ltr-property-underwrite
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-str-vs-ltr-property-underwrite`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-str-vs-ltr-property-underwrite.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `zpid` | string | yes | Numeric Zillow property ID (zpid), e.g. "29505949". Used for live property, tax and Zestimate lookups. |
| `location` | string | yes | Neighborhood, city/state, or ZIP code (e.g. "Austin, TX") for area rent trends, Airbnb comps and hotel anchor. |
| `down_payment_pct` | number | no | Down payment percentage (0-100, default 20) used to compute 30-year mortgage principal and cash-on-cash yield. |
| `bedrooms` | integer | no | Optional minimum bedroom filter for Airbnb comparable stays; defaults to the Zillow property bedroom count. |
| `check_in_date` | string | no | Optional YYYY-MM-DD check-in date for Airbnb/Booking nightly rate sampling (defaults to 30 days ahead). |
| `check_out_date` | string | no | Optional YYYY-MM-DD check-out date after check_in_date (defaults to 3 nights after check-in). |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `zillow_property` | `zillow:/get_property_details` | Required | `$0.01` | `default` | Zillow property details: list price, beds/baths, sqft, tax assessment & listing metadata by zpid |
| `airbnb_search` | `litescrape:/airbnb/search` | Optional | `$0.00015` | `default` | Live Airbnb short-term rental comps by destination, dates, room type and bedrooms |
| `zillow_zestimate` | `zillow:/get_zestimate` | Optional | `$0.03` | `default` | Zillow automated home valuation (Zestimate) and long-term Rent Zestimate by zpid |
| `zillow_neighborhood` | `zillow:/get_neighborhood_data` | Optional | `$0.02` | `default` | Zillow area ZHVI home-value index, 100-month rent index (ZORI) and sale-to-list market stats |
| `zillow_mortgage_rates` | `zillow:/get_mortgage_rates` | Optional | `$0.05` | `default` | Daily Zillow Home Loans 30-year fixed, 15-year fixed, FHA and VA mortgage interest rates |
| `booking_search` | `anyapi:/booking.search` | Optional | `$0.0008` | `badger` | Live Booking.com nightly hotel rate anchor on locked low-cost badger route |

## Free Official Feeds & Local Engines

- Deterministic 30-year PITI amortization, cash-on-cash and break-even STR occupancy model

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-str-vs-ltr-property-underwrite \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"zpid":"29505949","location":"Austin, TX","down_payment_pct":20,"bedrooms":3}'
```

## Example Input

```json
{
  "zpid": "29505949",
  "location": "Austin, TX",
  "down_payment_pct": 20,
  "bedrooms": 3
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "underwrite_us_str_vs_ltr_property",
    "arguments": {
      "zpid": "29505949",
      "location": "Austin, TX",
      "down_payment_pct": 20,
      "bedrooms": 3
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1500`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
