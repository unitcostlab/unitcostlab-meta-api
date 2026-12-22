# R83: Residential Property Hidden Insurance-Surge, Property-Tax Reset & HOA Cliff Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap` · MCP `audit_residential_acquisition_insurance_and_hoa_cliff` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before buying a US condo or flip to catch post-close property tax resets, insurance spikes, and HOA special-assessment sell-offs. Requires property_address (optional purchase_price_usd and total_building_units). Returns post-close tax reset, stressed monthly carrying stack, building sell-off ratio, and HOA cliff veto. $0.45/call ($0 on errors). Hidden carrying-cost, HOA assessment & insurance shock audit; not title search.

- **Domain**: US Residential & Condo Acquisition Hidden Carrying-Cost & Special Assessment Risk
- **Built For**: US residential home buyers, condo investors, and flippers avoiding surprise post-close tax resets, coastal insurance surges, and HOA special-assessment stampedes
- **Latency Target**: 4–18s live property details × MLS building inventory × special-assessment web search × tax reset model
- **Portal Page**: https://api.unitcostlab.com/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `property_address` | string | yes | Full US street address including city, state, and ZIP (e.g. "888 Brickell Key Dr, Miami, FL 33131"). |
| `purchase_price_usd` | number | no | Optional target purchase price in USD for post-closing property tax reset modeling. |
| `estimated_monthly_rent_usd` | number | no | Optional expected gross monthly rent in USD to compute carrying-cost burden. |
| `total_building_units` | integer | no | Optional total units in the condo/HOA building to detect owner sell-off stampede (>12% listed). |
| `year_built` | integer | no | Optional construction year (pre-1995 coastal condos face mandatory milestone/SIRS reserve assessments). |
| `current_monthly_hoa_usd` | number | no | Optional seller-disclosed monthly HOA fee in USD. |
| `current_annual_insurance_usd` | number | no | Optional seller-disclosed annual property insurance premium in USD. |
| `zpid` | string | no | Optional Zillow Property ID (zpid) for direct listing tax/HOA cross-check. |
| `homes_listing_url` | string | no | Optional Homes.com property listing URL for detailed HOA/tax/building metadata. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Homes.com Property Tax & HOA Records
- Realtor.com Active MLS Listings
- Zillow Property Records
- Live Public Web Research Index

### Official, Public & Analytical Sources

- FEMA National Flood Hazard Layer (NFHL) & US Census Geocoder Live API
- US State Effective Property Tax Reset Table (ACS 2023 Static Rule Table)

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"property_address":"888 Brickell Key Dr, Miami, FL 33131","purchase_price_usd":540000,"estimated_monthly_rent_usd":3400,"total_building_units":180,"year_built":1982,"current_monthly_hoa_usd":1150}'
```

## Example Input

```json
{
  "property_address": "888 Brickell Key Dr, Miami, FL 33131",
  "purchase_price_usd": 540000,
  "estimated_monthly_rent_usd": 3400,
  "total_building_units": 180,
  "year_built": 1982,
  "current_monthly_hoa_usd": 1150
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap/sample`). Run a live call for real-time market values.

```json
{
  "property_address": "888 Brickell Key Dr, Miami, FL 33131",
  "state_code": "sample_state_code",
  "verdict": "ABORT_HOA_INSURANCE_CLIFF_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "HOA_SPECIAL_ASSESSMENT_STAMPEDE_VETO",
  "hidden_cost_breakdown": {
    "modeled_purchase_price_usd": 49.99,
    "seller_prior_annual_tax_usd": 49.99,
    "post_close_annual_tax_reset_usd": 49.99,
    "annual_tax_jump_usd": 49.99,
    "state_effective_tax_rate_pct": 24.5,
    "property_tax_table_vintage": "sample_property_tax_table_vinta",
    "monthly_hoa_usd": 49.99,
    "stressed_monthly_insurance_usd": 49.99,
    "stressed_monthly_total_carry_usd": 49.99,
    "worst_case_monthly_carry_usd": 49.99,
    "rss_monthly_carry_usd": 49.99,
    "carry_to_gross_rent_pct": 24.5
  },
  "fema_flood_hazard": {
    "verification_status": "VERIFIED_LIVE",
    "matched_address": "sample_matched_address",
    "flood_zone": "sample_flood_zone",
    "sfha_high_risk": false,
    "firm_effective_date": "2026-12-20"
  },
  "building_stampede_audit": {
    "same_building_active_listings": 12,
    "same_building_price_cut_listings": 12,
    "total_building_units": 12,
    "building_active_listing_rate_pct": 24.5,
    "stampede_threshold_breached": false,
    "year_built": 12,
    "coastal_milestone_sirs_exposure": false
  },
  "special_assessment_news_hits": [
    {
      "title": "sample_title",
      "url": "https://example.com/public-evidence",
      "signal_excerpt": "sample_signal_excerpt"
    }
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "due_diligence_demands": [
    "sample_due_diligence_demands_0"
  ],
  "sources": [
    {
      "source": "Homes.com Property Tax & HOA Records",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Realtor.com Active MLS Listings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "FEMA National Flood Hazard Layer (NFHL) & US Census Geocoder Live API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R83",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R83-sample-001"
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
    "name": "audit_residential_acquisition_insurance_and_hoa_cliff",
    "arguments": {
      "property_address": "888 Brickell Key Dr, Miami, FL 33131",
      "purchase_price_usd": 540000,
      "estimated_monthly_rent_usd": 3400,
      "total_building_units": 180,
      "year_built": 1982,
      "current_monthly_hoa_usd": 1150
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
