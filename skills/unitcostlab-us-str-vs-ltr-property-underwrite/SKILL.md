---
name: unitcostlab-us-str-vs-ltr-property-underwrite
description: "US Property STR vs LTR Cash-Flow Underwriting — Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow. Requires Zillow zpid (or Zillow listing URL) and location (city/state or ZIP). Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy. $0.75/call ($0 on errors). Not for non-US properties, HOA bylaws legal review, or generic mortgage theory."
homepage: https://api.unitcostlab.com/recipes/us-str-vs-ltr-property-underwrite
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-str-vs-ltr-property-underwrite
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-str-vs-ltr-property-underwrite.json
---

# US Property STR vs LTR Cash-Flow Underwriting

Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow. Requires Zillow zpid (or Zillow listing URL) and location (city/state or ZIP). Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy. $0.75/call ($0 on errors). Not for non-US properties, HOA bylaws legal review, or generic mortgage theory.

- **Audience**: Real estate investors, STR operators, acquisition analysts, and underwriting agents
- **Domain**: US Real Estate & Short-Term Rental Investment
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–14s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-str-vs-ltr-property-underwrite
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-str-vs-ltr-property-underwrite.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-str-vs-ltr-property-underwrite": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-str-vs-ltr-property-underwrite",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `underwrite_us_str_vs_ltr_property`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-str-vs-ltr-property-underwrite`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-str-vs-ltr-property-underwrite" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"zpid":"29505949","location":"Austin, TX","down_payment_pct":20,"bedrooms":3}'
```

### Example Input JSON

```json
{
  "zpid": "29505949",
  "location": "Austin, TX",
  "down_payment_pct": 20,
  "bedrooms": 3
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
