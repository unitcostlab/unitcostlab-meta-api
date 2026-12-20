# R20: Used Car True Value, Dealer Markup & NHTSA Recall Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/used-car-true-value-recall-audit` · MCP `audit_used_car_value_and_recalls` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `carfax_value` | `carfax:/get_carfax_value` | Required | `$0.01` | `default` | CARFAX Value onePrice estimate, listing price, value badge (GREAT/GOOD/FAIR/HIGH) and payment quote by VIN |
| `carfax_history` | `carfax:/get_vehicle_history_summary` | Required | `$0.01` | `default` | CARFAX vehicle history summary: accidents, ownership count, service records and personal/fleet use by VIN |
| `edmunds_vehicle` | `edmunds:/get_vehicle_details` | Required | `$0.01` | `default` | Edmunds vehicle listing details, market pricing, specs, history and dealer info by 17-char VIN |
| `carfax_listing` | `carfax:/get_listing_detail` | Optional | `$0.01` | `default` | CARFAX active vehicle listing specs, mileage, dealer details, reliability rating and price badge by VIN |
| `edmunds_inventory` | `edmunds:/search_inventory` | Optional | `$0.01` | `default` | Edmunds comparable used/new vehicle inventory near a US ZIP with price, mileage and deal ratings |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
