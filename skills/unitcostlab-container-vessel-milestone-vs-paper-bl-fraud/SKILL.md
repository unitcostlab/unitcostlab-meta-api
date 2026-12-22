---
name: unitcostlab-container-vessel-milestone-vs-paper-bl-fraud
description: "Pre-Wire Ocean Container Live Milestone vs Fake/Unloaded B/L Shield — Use before wiring a balance payment on a Bill of Lading to verify the container actually loaded on the vessel and departed. Requires container_number, origin_port, and destination_port. Runs ISO 6346 check-digit math, live carrier container milestones, origin-port match, and port disruption risk. $0.50/call ($0 on errors). Container milestone and B/L fraud verification only; not customs clearance."
homepage: https://api.unitcostlab.com/recipes/container-vessel-milestone-vs-paper-bl-fraud
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud
  openapi_url: https://api.unitcostlab.com/openapi/recipes/container-vessel-milestone-vs-paper-bl-fraud.json
---

# Pre-Wire Ocean Container Live Milestone vs Fake/Unloaded B/L Shield

Use before wiring a balance payment on a Bill of Lading to verify the container actually loaded on the vessel and departed. Requires container_number, origin_port, and destination_port. Runs ISO 6346 check-digit math, live carrier container milestones, origin-port match, and port disruption risk. $0.50/call ($0 on errors). Container milestone and B/L fraud verification only; not customs clearance.

- **Audience**: Importers, freight forwarders, and trade-finance teams verifying live carrier milestones before releasing 60% balance payments against a scanned Bill of Lading
- **Domain**: Trade Finance Pre-Wire Verification & Ocean Freight Fraud Prevention
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–18s ISO 6346 check-digit × live carrier milestone tracking × destination port weather/disruption
- **Live Tool Page**: https://api.unitcostlab.com/recipes/container-vessel-milestone-vs-paper-bl-fraud
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/container-vessel-milestone-vs-paper-bl-fraud.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-container-vessel-milestone-vs-paper-bl-fraud": {
      "url": "https://api.unitcostlab.com/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `verify_container_live_milestone_vs_bl`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/container-vessel-milestone-vs-paper-bl-fraud`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/container-vessel-milestone-vs-paper-bl-fraud" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"container_number":"MSCU1234566","origin_port":"CNYTN","destination_port":"USLAX"}'
```

### Example Input JSON

```json
{
  "container_number": "MSCU1234566",
  "origin_port": "CNYTN",
  "destination_port": "USLAX"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
