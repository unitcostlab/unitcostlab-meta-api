---
name: unitcostlab-return-vs-rewrite-triage
description: "Return Ticket, Listing Copy & Batch Inspection Triage — Route de-identified returns to inspection, listing edits or review. Match the version at purchase, count one defect per linked order and keep verified evidence ahead of reposts. Read decision.action and tickets. ($0.06/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/return-vs-rewrite-triage
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: ecommerce-intel
  pricing_usd: "0.06"
  mcp_url: https://api.unitcostlab.com/mcp/return-vs-rewrite-triage
  openapi_url: https://api.unitcostlab.com/openapi/return-vs-rewrite-triage.json
---

# Return Ticket, Listing Copy & Batch Inspection Triage

Route de-identified returns to inspection, listing edits or review. Match the version at purchase, count one defect per linked order and keep verified evidence ahead of reposts. Read decision.action and tickets.

- **Audience**: After-sales managers and quality teams
- **Domain**: Retail operations
- **Pricing**: 6 credits (`$0.06` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/return-vs-rewrite-triage
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/return-vs-rewrite-triage.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-return-vs-rewrite-triage": {
      "url": "https://api.unitcostlab.com/mcp/return-vs-rewrite-triage",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `return_vs_rewrite_triage`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/return-vs-rewrite-triage`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/return-vs-rewrite-triage" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"listings":[{"sku":"folio","version":"v2","claims":[{"issue":"material","value":"linen"}]}],"reports":[{"id":"r1","source":"return","sku":"folio","batch":"lot1","listing_version":"v2","verified_order":true,"issue":"fit","reason":"Too small for A4.","expected":"A4","observed":"A5"},{"id":"r2","source":"return","sku":"folio","batch":"lot1","listing_version":"v2","verified_order":true,"issue":"breakage","reason":"The ring snapped during opening.","inspection_confirmed":true},{"id":"r3","source":"shop","issue":"delivery","reason":"Arrived late."}]}'
```

### Example Input JSON

```json
{
  "listings": [
    {
      "sku": "folio",
      "version": "v2",
      "claims": [
        {
          "issue": "material",
          "value": "linen"
        }
      ]
    }
  ],
  "reports": [
    {
      "id": "r1",
      "source": "return",
      "sku": "folio",
      "batch": "lot1",
      "listing_version": "v2",
      "verified_order": true,
      "issue": "fit",
      "reason": "Too small for A4.",
      "expected": "A4",
      "observed": "A5"
    },
    {
      "id": "r2",
      "source": "return",
      "sku": "folio",
      "batch": "lot1",
      "listing_version": "v2",
      "verified_order": true,
      "issue": "breakage",
      "reason": "The ring snapped during opening.",
      "inspection_confirmed": true
    },
    {
      "id": "r3",
      "source": "shop",
      "issue": "delivery",
      "reason": "Arrived late."
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
