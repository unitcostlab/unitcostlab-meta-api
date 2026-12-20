---
name: unitcostlab-us-neighborhood-relocation-cost-index
description: "US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit — Use before moving to a US city or negotiating relocation to audit Zillow values, Homes.com rents, gas and AQI. Requires city_state and state_code (optional household_income_usd, property_type). Fuses Zillow values, Homes.com rents, Census income, AAA gas and IQAir into rent-burden % and a 0-100 score. $0.50/call ($0 on errors). Not for Airbnb investment underwriting, commercial leases, or non-US moves."
homepage: https://api.unitcostlab.com/recipes/us-neighborhood-relocation-cost-index
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-neighborhood-relocation-cost-index
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-neighborhood-relocation-cost-index.json
---

# US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit

Use before moving to a US city or negotiating relocation to audit Zillow values, Homes.com rents, gas and AQI. Requires city_state and state_code (optional household_income_usd, property_type). Fuses Zillow values, Homes.com rents, Census income, AAA gas and IQAir into rent-burden % and a 0-100 score. $0.50/call ($0 on errors). Not for Airbnb investment underwriting, commercial leases, or non-US moves.

- **Audience**: Relocating professionals, remote workers, HR mobility teams, and consumer agents
- **Domain**: Consumer Relocation & Household Affordability
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-neighborhood-relocation-cost-index
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-neighborhood-relocation-cost-index.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-neighborhood-relocation-cost-index": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-neighborhood-relocation-cost-index",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `score_us_neighborhood_relocation_cost`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-neighborhood-relocation-cost-index`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-neighborhood-relocation-cost-index" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"city_state":"Raleigh, NC","state_code":"NC","household_income_usd":135000,"property_type":"houses"}'
```

### Example Input JSON

```json
{
  "city_state": "Raleigh, NC",
  "state_code": "NC",
  "household_income_usd": 135000,
  "property_type": "houses"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
