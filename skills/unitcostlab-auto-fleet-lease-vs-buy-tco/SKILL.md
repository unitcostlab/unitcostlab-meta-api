---
name: unitcostlab-auto-fleet-lease-vs-buy-tco
description: "US Auto Lease vs Buy 36-Month Total Cost Underwriter — Use when comparing 36-month US auto lease vs buy TCO including state gas or EV charging costs. Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain). Fuses CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls into a 36m verdict. $0.40/call ($0 on errors). Not for auto insurance quotes, standalone accident title checks, or non-US vehicles."
homepage: https://api.unitcostlab.com/recipes/auto-fleet-lease-vs-buy-tco
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/auto-fleet-lease-vs-buy-tco
  openapi_url: https://api.unitcostlab.com/openapi/recipes/auto-fleet-lease-vs-buy-tco.json
---

# US Auto Lease vs Buy 36-Month Total Cost Underwriter

Use when comparing 36-month US auto lease vs buy TCO including state gas or EV charging costs. Requires 17-char vin, US state_code and 5-digit zip (optional make, model, powertrain). Fuses CARFAX payment/value, Edmunds, Cars.com comps, AAA fuel/EV rates and NHTSA recalls into a 36m verdict. $0.40/call ($0 on errors). Not for auto insurance quotes, standalone accident title checks, or non-US vehicles.

- **Audience**: Fleet managers, corporate auto-leasing analysts, and US vehicle buyers
- **Domain**: Automotive Finance & Fleet TCO Underwriting
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–18s live CARFAX × Edmunds × Cars.com × AAA Fuel/EV × NHTSA
- **Live Tool Page**: https://api.unitcostlab.com/recipes/auto-fleet-lease-vs-buy-tco
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/auto-fleet-lease-vs-buy-tco.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-auto-fleet-lease-vs-buy-tco": {
      "url": "https://api.unitcostlab.com/mcp/recipes/auto-fleet-lease-vs-buy-tco",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `underwrite_auto_lease_vs_buy_tco`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/auto-fleet-lease-vs-buy-tco`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/auto-fleet-lease-vs-buy-tco" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"vin":"5YJ3E1EA5PF512345","state_code":"CA","zip":"94107","make":"tesla","model":"model-3","powertrain":"ev","monthly_lease_quote_usd":449}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
