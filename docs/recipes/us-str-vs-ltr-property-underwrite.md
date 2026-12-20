# R13: US Property STR vs LTR Cash-Flow Underwriting

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-str-vs-ltr-property-underwrite` · MCP `underwrite_us_str_vs_ltr_property` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow. Requires Zillow zpid (or Zillow listing URL) and location (city/state or ZIP). Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy. $0.75/call ($0 on errors). Not for non-US properties, HOA bylaws legal review, or generic mortgage theory.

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
| `zpid` | string | yes | Numeric Zillow property ID (zpid) or Zillow listing URL (e.g. "29505949" or "https://www.zillow.com/homedetails/.../29505949_zpid/"). |
| `location` | string | yes | Neighborhood, city/state, or ZIP code (e.g. "Austin, TX") for area rent trends, Airbnb comps and hotel anchor. |
| `down_payment_pct` | number | no | Down payment percentage (0-100, default 20) used to compute 30-year mortgage principal and cash-on-cash yield. |
| `bedrooms` | integer | no | Optional minimum bedroom filter for Airbnb comparable stays; defaults to the Zillow property bedroom count. |
| `check_in_date` | string | no | Optional YYYY-MM-DD check-in date for Airbnb/Booking nightly rate sampling (defaults to 30 days ahead). |
| `check_out_date` | string | no | Optional YYYY-MM-DD check-out date after check_in_date (defaults to 3 nights after check-in). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Zillow Property Records
- Airbnb Short-Term Rental Listings
- Zillow Valuation & Rent Estimates
- Zillow Neighborhood Housing Data
- US Mortgage Rate Benchmark
- Booking.com Hotel & Lodging Rates

### Official, Public & Analytical Sources

- FRED MORTGAGE30US official 30-year fixed rate
- US Census ACS state effective property tax table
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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-str-vs-ltr-property-underwrite/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STR_ADVANTAGE",
  "zpid": "29505949",
  "location": "Austin, TX",
  "summary": "Illustrative sanitized R13 (US STR vs LTR Underwriter) sample report. Call /v1/recipes/us-str-vs-ltr-property-underwrite for live data.",
  "property": {
    "address": "sample_address",
    "asking_price_usd": 49.99,
    "zestimate_usd": 49.99,
    "price_vs_zestimate_pct": 24.5,
    "beds": 15,
    "baths": 15,
    "sqft": 15,
    "annual_tax_usd": 49.99
  },
  "financing": {
    "mortgage_rate_30y_pct": 24.5,
    "rate_source": "FRED_OFFICIAL_LIVE",
    "down_payment_usd": 49.99,
    "monthly_piti_usd": 49.99
  },
  "ltr_underwriting": {
    "monthly_rent_usd": 49.99,
    "rent_source": "sample_rent_source",
    "area_typical_home_usd": 49.99,
    "area_typical_rent_usd": 49.99,
    "net_monthly_cash_flow_usd": 49.99,
    "annual_cash_on_cash_pct": 24.5
  },
  "str_underwriting": {
    "airbnb_comps_count": 12,
    "median_nightly_usd": 49.99,
    "p25_nightly_usd": 49.99,
    "p75_nightly_usd": 49.99,
    "booking_hotel_median_usd": 49.99,
    "est_monthly_net_at_60pct_occ_usd": 24.5,
    "breakeven_occupancy_pct": 24.5,
    "annual_cash_on_cash_pct": 24.5
  },
  "decision_boundaries": {
    "max_purchase_price_usd": 49.99,
    "min_str_occupancy_pct": 24.5,
    "max_tolerable_mortgage_rate_pct": 24.5
  },
  "stress_scenarios": [
    {
      "scenario": "sample_scenario",
      "str_net_monthly_usd": 49.99,
      "ltr_net_monthly_usd": 49.99,
      "cash_flow_positive": false
    }
  ],
  "key_risks": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Zillow Property Records",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Airbnb Short-Term Rental Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "FRED MORTGAGE30US official 30-year fixed rate",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R13",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R13-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
