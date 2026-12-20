---
name: unitcostlab-overseas-pain-to-sourcing-brief
description: "Overseas buyer feedback to sample requirement — Use before paying a factory sample fee to turn overseas buyer complaints into measurable QC specs, pocket/sleeve fit checks, order-vs-quote reconciliation, and IP/artwork screens. Supply product, target_market, requirement, title, and detail (plus optional sample_check/artwork). Returns factory sample check brief, dimensional tolerances, and IP/restock holds before funding samples. $0.06/call ($0 on errors). Preliminary brief & rights screen; not trademark legal clearance."
homepage: https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: trade-sourcing
  pricing_usd: "0.06"
  mcp_url: https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief
  openapi_url: https://api.unitcostlab.com/openapi/overseas-pain-to-sourcing-brief.json
---

# Overseas buyer feedback to sample requirement

Use before paying a factory sample fee to turn overseas buyer complaints into measurable QC specs, pocket/sleeve fit checks, order-vs-quote reconciliation, and IP/artwork screens. Supply product, target_market, requirement, title, and detail (plus optional sample_check/artwork). Returns factory sample check brief, dimensional tolerances, and IP/restock holds before funding samples. $0.06/call ($0 on errors). Preliminary brief & rights screen; not trademark legal clearance.

- **Audience**: Sourcing agents, product designers and licensed merchandise teams
- **Domain**: Product sourcing
- **Pricing**: 6 credits (`$0.06` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/overseas-pain-to-sourcing-brief.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-overseas-pain-to-sourcing-brief": {
      "url": "https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `overseas_pain_to_sourcing_brief`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/overseas-pain-to-sourcing-brief`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"product":"9-slot binder","target_market":"US","requirement":"wider pockets","aliases":["sleeve clearance"],"evidence":[{"id":"01","source":"clip-A","market":"US","quote":"Want wider pockets","author":"A"},{"id":"02","source":"clip-B","market":"US","quote":"Need more sleeve clearance","author":"B"}],"title":"Collector binder","detail":"Nine pockets per page","sample_check":{"metric":"净开口宽度","unit":"mm","minimum":68,"observed":65,"procedure":"装入双层卡套，量取每列净开口，满载倒置检查滑落。"}}'
```

### Example Input JSON

```json
{
  "product": "9-slot binder",
  "target_market": "US",
  "requirement": "wider pockets",
  "aliases": [
    "sleeve clearance"
  ],
  "evidence": [
    {
      "id": "01",
      "source": "clip-A",
      "market": "US",
      "quote": "Want wider pockets",
      "author": "A"
    },
    {
      "id": "02",
      "source": "clip-B",
      "market": "US",
      "quote": "Need more sleeve clearance",
      "author": "B"
    }
  ],
  "title": "Collector binder",
  "detail": "Nine pockets per page",
  "sample_check": {
    "metric": "净开口宽度",
    "unit": "mm",
    "minimum": 68,
    "observed": 65,
    "procedure": "装入双层卡套，量取每列净开口，满载倒置检查滑落。"
  }
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
