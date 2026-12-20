---
name: unitcostlab-used-car-true-value-recall-audit
description: "Used Car True Value, Dealer Markup & NHTSA Recall Audit — Use before buying or negotiating a used US vehicle by VIN to verify CARFAX fair value, accident history, Edmunds comps and open NHTSA recalls. Requires a 17-character vin (optional asking_price_usd and 5-digit zip). Fuses CARFAX valuation/history, Edmunds market comps and NHTSA federal recalls into dealer markup %, hazard flags and a target offer. $0.40/call ($0 on errors). Not for auto insurance quotes, financing approval, or non-US vehicle registrations."
homepage: https://api.unitcostlab.com/recipes/used-car-true-value-recall-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/used-car-true-value-recall-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/used-car-true-value-recall-audit.json
---

# Used Car True Value, Dealer Markup & NHTSA Recall Audit

Use before buying or negotiating a used US vehicle by VIN to verify CARFAX fair value, accident history, Edmunds comps and open NHTSA recalls. Requires a 17-character vin (optional asking_price_usd and 5-digit zip). Fuses CARFAX valuation/history, Edmunds market comps and NHTSA federal recalls into dealer markup %, hazard flags and a target offer. $0.40/call ($0 on errors). Not for auto insurance quotes, financing approval, or non-US vehicle registrations.

- **Audience**: Car buyers, auto-buying agents, fleet managers, and dealer underwriters
- **Domain**: Automotive Valuation & Consumer Protection
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–12s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/used-car-true-value-recall-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/used-car-true-value-recall-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-used-car-true-value-recall-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/used-car-true-value-recall-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_used_car_value_and_recalls`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/used-car-true-value-recall-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/used-car-true-value-recall-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"vin":"5YJ3E1EA5PF512345","asking_price_usd":29900,"zip":"94107"}'
```

### Example Input JSON

```json
{
  "vin": "5YJ3E1EA5PF512345",
  "asking_price_usd": 29900,
  "zip": "94107"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
