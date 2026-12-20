# R20: Used Car True Value, Dealer Markup & NHTSA Recall Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/used-car-true-value-recall-audit` · MCP `audit_used_car_value_and_recalls` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before buying or negotiating a used US vehicle by VIN to verify CARFAX fair value, accident history, Edmunds comps and open NHTSA recalls. Requires a 17-character vin (optional asking_price_usd and 5-digit zip). Fuses CARFAX valuation/history, Edmunds market comps and NHTSA federal recalls into dealer markup %, hazard flags and a target offer. $0.40/call ($0 on errors). Not for auto insurance quotes, financing approval, or non-US vehicle registrations.

- **Domain**: Automotive Valuation & Consumer Protection
- **Built For**: Car buyers, auto-buying agents, fleet managers, and dealer underwriters
- **Latency Target**: 4–12s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/used-car-true-value-recall-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/used-car-true-value-recall-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/used-car-true-value-recall-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `vin` | string | yes | 17-character Vehicle Identification Number (VIN), e.g. "5YJ3E1EA5PF512345". |
| `asking_price_usd` | number | no | Optional dealer asking price in USD to calculate markup vs CARFAX & Edmunds fair value. |
| `zip` | string | no | Optional 5-digit US ZIP code to pull nearby Edmunds comparable listings and dealer distance. |
| `make` | string | no | Optional vehicle make slug (e.g. "toyota", "honda", "tesla") when overriding VIN decode. |
| `model` | string | no | Optional vehicle model slug (e.g. "camry", "civic", "model-3") for comparable search. |
| `year` | integer | no | Optional model year (e.g. 2023) to narrow Edmunds inventory comps and NHTSA recall checks. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- CARFAX Vehicle Valuation
- CARFAX Vehicle History Summary
- Edmunds Vehicle Market Pricing
- CARFAX Active Vehicle Listings
- Edmunds Comparable Vehicle Inventory

### Official, Public & Analytical Sources

- NHTSA vPIC official VIN decoder API
- NHTSA official federal safety recalls API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/used-car-true-value-recall-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"vin":"5YJ3E1EA5PF512345","asking_price_usd":29900,"zip":"94107"}'
```

## Example Input

```json
{
  "vin": "5YJ3E1EA5PF512345",
  "asking_price_usd": 29900,
  "zip": "94107"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/used-car-true-value-recall-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "BUY_GOOD_DEAL",
  "vin": "5YJ3E1EA5PF512345",
  "vehicle": {
    "year": 12,
    "make": "sample_make",
    "model": "sample_model",
    "trim": "sample_trim",
    "mileage": 12
  },
  "summary": "Illustrative sanitized R20 (Used Car Value & Recalls) sample report. Call /v1/recipes/used-car-true-value-recall-audit for live data.",
  "valuation": {
    "asking_price_usd": 49.99,
    "carfax_one_price_usd": 49.99,
    "carfax_badge": "sample_carfax_badge",
    "edmunds_price_usd": 49.99,
    "local_comp_median_usd": 49.99,
    "local_comps_sampled": 12,
    "estimated_fair_value_usd": 49.99,
    "dealer_markup_pct": 24.5,
    "suggested_offer_usd": 49.99
  },
  "history_and_recalls": {
    "accidents_reported": false,
    "owner_count": 12,
    "service_records_count": 12,
    "commercial_or_fleet_use": false,
    "nhtsa_recalls_count": 12,
    "top_recalls": [
      "sample_top_recalls_0"
    ]
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "CARFAX Vehicle Valuation",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CARFAX Vehicle History Summary",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "NHTSA vPIC official VIN decoder API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R20",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R20-sample-001"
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
    "name": "audit_used_car_value_and_recalls",
    "arguments": {
      "vin": "5YJ3E1EA5PF512345",
      "asking_price_usd": 29900,
      "zip": "94107"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
