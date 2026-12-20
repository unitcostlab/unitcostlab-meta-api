# R46: US Auto Lease vs Buy 36-Month Total Cost Underwriter

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/auto-fleet-lease-vs-buy-tco` · MCP `underwrite_auto_lease_vs_buy_tco` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `carfax_estimated_payment` | `carfax:/get_estimated_payment` | Required | `$0.01` | `default` | CARFAX VIN-level estimated monthly finance/loan payment and term breakdown |
| `carfax_value` | `carfax:/get_carfax_value` | Required | `$0.01` | `default` | CARFAX Value onePrice estimate, listing price, value badge (GREAT/GOOD/FAIR/HIGH) and payment quote by VIN |
| `edmunds_vehicle` | `edmunds:/get_vehicle_details` | Required | `$0.01` | `default` | Edmunds vehicle listing details, market pricing, specs, history and dealer info by 17-char VIN |
| `aaa_state_price_details` | `aaa-gas-prices:/get_state_price_details` | Required | `$0.01` | `default` | AAA detailed state regular/mid/premium/diesel fuel prices by two-letter state_code |
| `cars_search_listings` | `cars.com:/search_listings` | Optional | `$0.03` | `default` | Cars.com US dealership inventory listings by make/model/ZIP for lease-vs-buy depreciation comps |
| `aaa_ev_charging_prices` | `aaa-gas-prices:/get_ev_charging_prices` | Optional | `$0.01` | `default` | AAA state-by-state public EV charging per-kWh rates across the United States |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
