---
name: unitcostlab-customs-bol-budget-probe
description: "Bill of lading search scope and cost preview — Use before spending paid credits on Tendata or bill-of-lading (BOL) trade databases to match local HTS filters and size a fixed-page export budget. Supply product description plus saved count requests or broad/narrow totals and fee schedule. Returns candidate HTS filters, subset vs peak page credit holds, and safe query budget. $0.04/call ($0 on errors). Never buys or fetches live BOL rows; manual totals are estimates only."
homepage: https://api.unitcostlab.com/tools/customs-bol-budget-probe
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: trade-sourcing
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/customs-bol-budget-probe
  openapi_url: https://api.unitcostlab.com/openapi/customs-bol-budget-probe.json
---

# Bill of lading search scope and cost preview

Use before spending paid credits on Tendata or bill-of-lading (BOL) trade databases to match local HTS filters and size a fixed-page export budget. Supply product description plus saved count requests or broad/narrow totals and fee schedule. Returns candidate HTS filters, subset vs peak page credit holds, and safe query budget. $0.04/call ($0 on errors). Never buys or fetches live BOL rows; manual totals are estimates only.

- **Audience**: Import researchers purchasing shipment data
- **Domain**: Trade data procurement
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/customs-bol-budget-probe
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/customs-bol-budget-probe.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-customs-bol-budget-probe": {
      "url": "https://api.unitcostlab.com/mcp/customs-bol-budget-probe",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `customs_bol_budget_probe`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/customs-bol-budget-probe`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/customs-bol-budget-probe" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"description":"playing cards","broad_total":2300,"narrow_total":73,"budget_usd":2,"fee":{"unit_usd":0.5,"rows_per_unit":25}}'
```

### Example Input JSON

```json
{
  "description": "playing cards",
  "broad_total": 2300,
  "narrow_total": 73,
  "budget_usd": 2,
  "fee": {
    "unit_usd": 0.5,
    "rows_per_unit": 25
  }
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
