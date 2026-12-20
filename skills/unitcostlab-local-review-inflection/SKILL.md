---
name: unitcostlab-local-review-inflection
description: "Branch Review Drop & Menu Price Check — Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes. ($0.04/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/local-review-inflection
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: ecommerce-intel
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/local-review-inflection
  openapi_url: https://api.unitcostlab.com/openapi/local-review-inflection.json
---

# Branch Review Drop & Menu Price Check

Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes.

- **Audience**: Franchise operators and review managers
- **Domain**: Local operations
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/local-review-inflection
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/local-review-inflection.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-local-review-inflection": {
      "url": "https://api.unitcostlab.com/mcp/local-review-inflection",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `local_review_inflection`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-review-inflection`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/local-review-inflection" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"brand":"Harbor","format":"cafes","as_of":"2026-12-20T00:00:00Z","branches":[{"place_id":"east","source_place_id":"east","lifetime_rating":4.6,"lifetime_review_count":1200,"reviews":[{"review_id":"east0","rating":1,"published_at":"2026-12-10T12:00:00Z","issue":"late_service"},{"review_id":"east1","rating":2,"published_at":"2026-12-11T12:00:00Z","issue":"late_service"},{"review_id":"east2","rating":3,"published_at":"2026-12-12T12:00:00Z"},{"review_id":"east3","rating":2,"published_at":"2026-12-13T12:00:00Z","issue":"late_service"},{"review_id":"east4","rating":5,"published_at":"2026-12-14T12:00:00Z"},{"review_id":"east5","rating":3,"published_at":"2026-12-15T12:00:00Z"},{"review_id":"east6","rating":2,"published_at":"2026-12-16T12:00:00Z","issue":"late_service"},{"review_id":"east7","rating":1,"published_at":"2026-12-17T12:00:00Z","issue":"late_service"}]}]}'
```

### Example Input JSON

```json
{
  "brand": "Harbor",
  "format": "cafes",
  "as_of": "2026-12-20T00:00:00Z",
  "branches": [
    {
      "place_id": "east",
      "source_place_id": "east",
      "lifetime_rating": 4.6,
      "lifetime_review_count": 1200,
      "reviews": [
        {
          "review_id": "east0",
          "rating": 1,
          "published_at": "2026-12-10T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east1",
          "rating": 2,
          "published_at": "2026-12-11T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east2",
          "rating": 3,
          "published_at": "2026-12-12T12:00:00Z"
        },
        {
          "review_id": "east3",
          "rating": 2,
          "published_at": "2026-12-13T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east4",
          "rating": 5,
          "published_at": "2026-12-14T12:00:00Z"
        },
        {
          "review_id": "east5",
          "rating": 3,
          "published_at": "2026-12-15T12:00:00Z"
        },
        {
          "review_id": "east6",
          "rating": 2,
          "published_at": "2026-12-16T12:00:00Z",
          "issue": "late_service"
        },
        {
          "review_id": "east7",
          "rating": 1,
          "published_at": "2026-12-17T12:00:00Z",
          "issue": "late_service"
        }
      ]
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
