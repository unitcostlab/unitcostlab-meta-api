# R68: US Home Buyer Closed-Comps Nash Bargaining Offer & Tolerance-Stack Underwriter

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-home-buyer-nash-offer-underwriter` · MCP `underwrite_us_home_nash_offer` · **75 credits (`$0.75`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before submitting a US home offer to anchor fair value on closed sales, solve a Nash offer ladder, and stress-test PITI solvency. Requires location and asking_price_usd (optional sqft, beds, days_on_market). Returns closed-comps fair value, opening/Nash/walk-away ladder (or NO_ZOPA walk-away), and stressed monthly PITI. $0.75/call ($0 on errors). US buyer offer underwriting only; not an appraisal, mortgage quote, or legal advice.

- **Domain**: Residential Real Estate Negotiation & Carrying-Cost Solvency
- **Built For**: US home buyers, buyer agents, and residential investors structuring disciplined offer ladders anchored on closed sales
- **Latency Target**: 6–26s live closed sales × active MLS inventory × FRED 30Y mortgage × state tax
- **Portal Page**: https://api.unitcostlab.com/recipes/us-home-buyer-nash-offer-underwriter
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-home-buyer-nash-offer-underwriter`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-home-buyer-nash-offer-underwriter.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `location` | string | yes | US city, state or ZIP code of the target home (e.g. "Austin, TX", "Denver, CO 80202"). |
| `asking_price_usd` | number | yes | Current listing asking price in USD (e.g. 585000). |
| `sqft` | number | no | Optional subject home living area in square feet for price-per-sqft comparable anchoring. |
| `beds` | integer | no | Optional subject bedroom count to filter comparable closed sales. |
| `baths` | number | no | Optional subject bathroom count. |
| `days_on_market` | integer | no | Optional current listing days on market (DOM) to calibrate seller reservation pressure. |
| `price_cuts_count` | integer | no | Optional number of historical asking-price reductions on the subject listing. |
| `hoa_monthly_usd` | number | no | Monthly HOA dues in USD (default 0). |
| `down_payment_pct` | number | no | Buyer down-payment percentage of purchase price (default 20). |
| `buyer_max_monthly_piti_usd` | number | no | Optional buyer hard monthly PITI+HOA budget ceiling in USD to enforce affordability walk-away cap. |
| `zpid` | string | no | Optional exact Zillow ZPID for subject-property assessment and tax lookup. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Zillow Recently Closed Home Sales
- Zillow Active For-Sale Home Inventory
- Redfin Residential Sales & Inventory
- Realtor.com Active MLS Listings
- US Mortgage Rate Benchmark
- Zillow Property Records

### Official, Public & Analytical Sources

- FRED Freddie Mac 30Y Fixed Mortgage Rate (MORTGAGE30US)
- US State Effective Property Tax Table (Census ACS)
- Deterministic Asymmetric Nash Bargaining (E11) & Worst-Case Tolerance Stack (A08) kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-home-buyer-nash-offer-underwriter \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"location":"Denver, CO 80202","asking_price_usd":585000,"sqft":2100,"beds":3,"days_on_market":48,"price_cuts_count":1,"down_payment_pct":20}'
```

## Example Input

```json
{
  "location": "Denver, CO 80202",
  "asking_price_usd": 585000,
  "sqft": 2100,
  "beds": 3,
  "days_on_market": 48,
  "price_cuts_count": 1,
  "down_payment_pct": 20
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-home-buyer-nash-offer-underwriter/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_BUYER_LEVERAGE_BID",
  "location": "Denver, CO 80202",
  "asking_price_usd": 49.99,
  "summary": "Illustrative sanitized R68 (Home Nash Offer Underwrite) sample report. Call /v1/recipes/us-home-buyer-nash-offer-underwriter for live data.",
  "closed_comps_anchor": {
    "closed_sales_count": 12,
    "active_listings_count": 12,
    "closed_median_price_usd": 49.99,
    "closed_median_ppsf_usd": 49.99,
    "active_median_price_usd": 49.99,
    "closed_fair_value_usd": 49.99,
    "ask_vs_closed_fair_value_pct": 24.5,
    "sale_to_list_ratio": 15
  },
  "nash_offer_ladder": {
    "zopa_exists": false,
    "zopa_width_usd": 49.99,
    "buyer_bargaining_power": 15,
    "opening_anchor_offer_usd": 49.99,
    "nash_target_offer_usd": 49.99,
    "walk_away_ceiling_usd": 49.99,
    "estimated_seller_floor_usd": 49.99,
    "expected_buyer_surplus_usd": 49.99
  },
  "carrying_cost_tolerance_stack": {
    "mortgage_rate_30y_pct": 24.5,
    "state_effective_tax_rate_pct": 24.5,
    "nominal_monthly_piti_hoa_usd": 49.99,
    "worst_case_monthly_cost_usd": 49.99,
    "rss_monthly_cost_usd": 49.99,
    "dominant_cost_shock": "sample_dominant_cost_shock",
    "passes_buyer_budget_worst_case": false
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Zillow Recently Closed Home Sales",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Zillow Active For-Sale Home Inventory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "FRED Freddie Mac 30Y Fixed Mortgage Rate (MORTGAGE30US)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R68",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R68-sample-001"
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
    "name": "underwrite_us_home_nash_offer",
    "arguments": {
      "location": "Denver, CO 80202",
      "asking_price_usd": 585000,
      "sqft": 2100,
      "beds": 3,
      "days_on_market": 48,
      "price_cuts_count": 1,
      "down_payment_pct": 20
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **75 credits** (`$0.75` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
