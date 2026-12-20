---
name: unitcostlab-brand-channel-price-gap
description: "Brand vs channel checkout price and availability — Use when comparing delivered checkout totals (price, shipping, tax, stock, delivery date) for the same SKU across a brand DTC site and retail channels for single or split orders. Supply brand offer and channels offers (or dated draft order with needed_by date). Returns decision.action and execution.quote_rows showing the cheapest compliant single or split checkout. $0.05/call ($0 on errors). Undated offers are estimates only; no live checkout."
homepage: https://api.unitcostlab.com/tools/brand-channel-price-gap
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: ecommerce-intel
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/brand-channel-price-gap
  openapi_url: https://api.unitcostlab.com/openapi/brand-channel-price-gap.json
---

# Brand vs channel checkout price and availability

Use when comparing delivered checkout totals (price, shipping, tax, stock, delivery date) for the same SKU across a brand DTC site and retail channels for single or split orders. Supply brand offer and channels offers (or dated draft order with needed_by date). Returns decision.action and execution.quote_rows showing the cheapest compliant single or split checkout. $0.05/call ($0 on errors). Undated offers are estimates only; no live checkout.

- **Audience**: Brand managers and fulfillment operators
- **Domain**: Channel pricing
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/brand-channel-price-gap
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/brand-channel-price-gap.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-brand-channel-price-gap": {
      "url": "https://api.unitcostlab.com/mcp/brand-channel-price-gap",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `brand_channel_price_gap`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/brand-channel-price-gap`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/brand-channel-price-gap" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"brand":{"seller":"Shopify","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":20,"shipping":0,"status":"deliverable"},"channels":[{"seller":"Partner","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":16,"shipping":1,"status":"deliverable"},{"seller":"Club","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":16,"shipping":1,"status":"deliverable","member_only":true}]}'
```

### Example Input JSON

```json
{
  "brand": {
    "seller": "Shopify",
    "variant": "ink-black",
    "pack": 2,
    "postcode": "78701",
    "currency": "USD",
    "checkout": 20,
    "shipping": 0,
    "status": "deliverable"
  },
  "channels": [
    {
      "seller": "Partner",
      "variant": "ink-black",
      "pack": 2,
      "postcode": "78701",
      "currency": "USD",
      "checkout": 16,
      "shipping": 1,
      "status": "deliverable"
    },
    {
      "seller": "Club",
      "variant": "ink-black",
      "pack": 2,
      "postcode": "78701",
      "currency": "USD",
      "checkout": 16,
      "shipping": 1,
      "status": "deliverable",
      "member_only": true
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
