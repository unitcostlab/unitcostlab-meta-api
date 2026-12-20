---
name: unitcostlab-unit-price-normalize
description: "Multi-Pack, Weight, Volume & FX Unit-Price Comparator — Use when comparing 2–30 multi-pack or bulk offers across mixed weights, volumes, counts, currencies, and shipping to find the lowest landed unit price. Supply items (2–30 offers with price, pack size/unit, currency, optional purchase_target). Returns unit-price rankings and cheapest whole-pack order mix. $0.03/call ($0 on errors). Missing freight gives provisional lower bounds; uses European Central Bank FX (free at ecb.europa.eu)."
homepage: https://api.unitcostlab.com/tools/unit-price-normalize
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: trade-sourcing
  pricing_usd: "0.03"
  mcp_url: https://api.unitcostlab.com/mcp/unit-price-normalize
  openapi_url: https://api.unitcostlab.com/openapi/unit-price-normalize.json
---

# Multi-Pack, Weight, Volume & FX Unit-Price Comparator

Use when comparing 2–30 multi-pack or bulk offers across mixed weights, volumes, counts, currencies, and shipping to find the lowest landed unit price. Supply items (2–30 offers with price, pack size/unit, currency, optional purchase_target). Returns unit-price rankings and cheapest whole-pack order mix. $0.03/call ($0 on errors). Missing freight gives provisional lower bounds; uses European Central Bank FX (free at ecb.europa.eu).

- **Audience**: Shopping agents, grocery/CPG price trackers & B2B procurement workflows
- **Domain**: E-Commerce Comparison & Procurement Math
- **Pricing**: 3 credits (`$0.03` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <15ms deterministic / <2s live ECB FX
- **Live Tool Page**: https://api.unitcostlab.com/tools/unit-price-normalize
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/unit-price-normalize.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-unit-price-normalize": {
      "url": "https://api.unitcostlab.com/mcp/unit-price-normalize",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `normalize_unit_prices`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/unit-price-normalize`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/unit-price-normalize" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"target_currency":"USD","target_unit":"100g","purchase_target":{"quantity":300,"unit":"g"},"items":[{"id":"sku-small-bag","title":"Arabica Whole Bean Coffee 12 oz Bag","merchant":"QuickMart","price":11.99,"shipping_cost":4.99},{"id":"sku-twin-pack","title":"Arabica Whole Bean Coffee 2 x 500g Twin Pack","merchant":"RoastDirect","price":24.5,"shipping_cost":0},{"id":"sku-bulk-2lb","title":"Arabica Whole Bean Coffee 2 lb Value Bag","merchant":"WarehouseClub","price":27.99,"shipping_cost":0}]}'
```

### Example Input JSON

```json
{
  "target_currency": "USD",
  "target_unit": "100g",
  "purchase_target": {
    "quantity": 300,
    "unit": "g"
  },
  "items": [
    {
      "id": "sku-small-bag",
      "title": "Arabica Whole Bean Coffee 12 oz Bag",
      "merchant": "QuickMart",
      "price": 11.99,
      "shipping_cost": 4.99
    },
    {
      "id": "sku-twin-pack",
      "title": "Arabica Whole Bean Coffee 2 x 500g Twin Pack",
      "merchant": "RoastDirect",
      "price": 24.5,
      "shipping_cost": 0
    },
    {
      "id": "sku-bulk-2lb",
      "title": "Arabica Whole Bean Coffee 2 lb Value Bag",
      "merchant": "WarehouseClub",
      "price": 27.99,
      "shipping_cost": 0
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
