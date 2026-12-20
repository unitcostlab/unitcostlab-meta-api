# R46: US Auto Lease vs Buy 36-Month Total Cost Underwriter

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/auto-fleet-lease-vs-buy-tco` · MCP `underwrite_auto_lease_vs_buy_tco` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when comparing 36-month US auto lease vs buy TCO including state gas or EV charging costs. Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain). Fuses CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls into a 36m verdict. $0.40/call ($0 on errors). Not for auto insurance quotes, standalone accident title checks, or non-US vehicles.

- **Domain**: Automotive Finance & Fleet TCO Underwriting
- **Built For**: Fleet managers, corporate auto-leasing analysts, and US vehicle buyers
- **Latency Target**: 5–18s live CARFAX × Edmunds × Cars.com × AAA Fuel/EV × NHTSA
- **Portal Page**: https://api.unitcostlab.com/recipes/auto-fleet-lease-vs-buy-tco
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/auto-fleet-lease-vs-buy-tco`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/auto-fleet-lease-vs-buy-tco.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `vin` | string | yes | 17-character US vehicle VIN for CARFAX payment/value and Edmunds pricing lookup (e.g. "5YJ3E1EA5PF512345"). |
| `state_code` | string | yes | Two-letter US state code for AAA live gasoline & EV public charging rates (e.g. "CA", "TX", "NY"). |
| `zip` | string | yes | 5-digit US ZIP code for Cars.com dealership comparable listings (e.g. "94107"). |
| `make` | string | no | Optional vehicle make slug for Cars.com comps (e.g. "tesla", "toyota", "ford"). |
| `model` | string | no | Optional vehicle model slug for Cars.com comps (e.g. "model-3", "camry", "f-150"). |
| `powertrain` | string | no | Vehicle powertrain type to select AAA state gas vs public EV kWh energy pricing (default "gas"). |
| `annual_miles` | integer | no | Expected annual mileage for 36-month fuel/charging cost projection (default 12000). |
| `monthly_lease_quote_usd` | number | no | Optional dealer monthly lease quote in USD (excluding down payment) to benchmark against buy-and-resell TCO. |
| `lease_due_at_signing_usd` | number | no | Upfront cash due at lease signing in USD (default 3000). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- CARFAX Financing Estimates
- CARFAX Vehicle Valuation
- Edmunds Vehicle Market Pricing
- AAA State Fuel Price Details
- Cars.com Active Vehicle Listings
- AAA Public EV Charging Rates

### Official, Public & Analytical Sources

- NHTSA vPIC VIN Decoder & Federal Safety Recalls API
- Deterministic 36-month depreciation & TCO engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/auto-fleet-lease-vs-buy-tco \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"vin":"5YJ3E1EA5PF512345","state_code":"CA","zip":"94107","make":"tesla","model":"model-3","powertrain":"ev","monthly_lease_quote_usd":449}'
```

## Example Input

```json
{
  "vin": "5YJ3E1EA5PF512345",
  "state_code": "CA",
  "zip": "94107",
  "make": "tesla",
  "model": "model-3",
  "powertrain": "ev",
  "monthly_lease_quote_usd": 449
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/auto-fleet-lease-vs-buy-tco/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "BUY_FINANCE_WINS_36M",
  "vin": "5YJ3E1EA5PF512345",
  "state_code": "CA",
  "powertrain": "gas",
  "summary": "Illustrative sanitized R46 (Auto Lease vs Buy TCO) sample report. Call /v1/recipes/auto-fleet-lease-vs-buy-tco for live data.",
  "pricing_and_energy": {
    "estimated_vehicle_price_usd": 49.99,
    "carfax_est_monthly_loan_usd": 49.99,
    "cars_com_comp_median_usd": 49.99,
    "cars_com_comps_sampled": 12,
    "state_regular_gas_usd_gal": 49.99,
    "state_ev_kwh_usd": 49.99,
    "nhtsa_recalls_count": 12
  },
  "tco_36m_comparison": {
    "buy_36m_net_cost_usd": 49.99,
    "lease_36m_net_cost_usd": 49.99,
    "energy_36m_cost_usd": 49.99,
    "buy_minus_lease_delta_usd": 49.99,
    "assumed_residual_36m_pct": 24.5
  },
  "decision_boundaries": {
    "breakeven_monthly_lease_usd": 49.99,
    "breakeven_36m_residual_pct": 24.5,
    "monthly_lease_sensitivity_usd": {
      "low": 15,
      "high": 15
    }
  },
  "stress_scenarios": [
    {
      "scenario": "residual_minus_10pp",
      "buy_36m_net_cost_usd": 49.99,
      "lease_36m_net_cost_usd": 49.99,
      "buy_minus_lease_delta_usd": 49.99,
      "winner": "BUY"
    }
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "CARFAX Financing Estimates",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CARFAX Vehicle Valuation",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "NHTSA vPIC VIN Decoder & Federal Safety Recalls API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R46",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R46-sample-001"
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
    "name": "underwrite_auto_lease_vs_buy_tco",
    "arguments": {
      "vin": "5YJ3E1EA5PF512345",
      "state_code": "CA",
      "zip": "94107",
      "make": "tesla",
      "model": "model-3",
      "powertrain": "ev",
      "monthly_lease_quote_usd": 449
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
