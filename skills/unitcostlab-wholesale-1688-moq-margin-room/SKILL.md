---
name: unitcostlab-wholesale-1688-moq-margin-room
description: "1688 MOQ, Purchase Ceiling & Break-Even Sell-Through — Use before ordering from 1688 or AliExpress under a fixed cash budget to pick the safest CNY/USD MOQ tier after TikTok Shop/Shopee/Amazon fees, creator cuts, freight, and returns. Supply MOQ tiers, retail price, channel fees, FX rate, and cash budget cap. Returns decision.action, optimal MOQ tier, purchase ceiling, and break-even sell-through units. $0.08/call ($0 on errors). Offline quote math only; supply import duties for non-US markets."
homepage: https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: trade-sourcing
  pricing_usd: "0.08"
  mcp_url: https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room
  openapi_url: https://api.unitcostlab.com/openapi/wholesale-1688-moq-margin-room.json
---

# 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through

Use before ordering from 1688 or AliExpress under a fixed cash budget to pick the safest CNY/USD MOQ tier after TikTok Shop/Shopee/Amazon fees, creator cuts, freight, and returns. Supply MOQ tiers, retail price, channel fees, FX rate, and cash budget cap. Returns decision.action, optimal MOQ tier, purchase ceiling, and break-even sell-through units. $0.08/call ($0 on errors). Offline quote math only; supply import duties for non-US markets.

- **Audience**: Wholesale buyers and marketplace operators
- **Domain**: Cross-border sourcing
- **Pricing**: 8 credits (`$0.08` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/wholesale-1688-moq-margin-room.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-wholesale-1688-moq-margin-room": {
      "url": "https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `wholesale_1688_moq_margin_room`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/wholesale-1688-moq-margin-room`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"sku":"binder-A5-blue","source":"1688","channel":"direct","market":"US","shipping_mode":"air_freight","quote_currency":"CNY","usd_per_quote_currency":0.14,"settlement_currency":"USD","usd_per_settlement_currency":1,"sale_price":12,"platform_pct":7,"creator_pct":0,"royalty_pct":5,"returns_allowance_pct":6,"ads_pct":8,"fulfillment_usd":2.2,"target_margin_pct":20,"us_duty_pct":15,"us_chapter99":true,"tiers":[{"sku":"binder-A5-blue","moq":50,"sellable_units":48,"unit_quote":29,"origin_to_port_usd":45,"first_leg_usd":100,"other_landed_usd":20},{"sku":"binder-A5-blue","moq":200,"sellable_units":198,"unit_quote":19,"origin_to_port_usd":50,"first_leg_usd":180,"other_landed_usd":20},{"sku":"binder-A5-blue","moq":500,"sellable_units":492,"unit_quote":16,"origin_to_port_usd":70,"first_leg_usd":310,"other_landed_usd":28}]}'
```

### Example Input JSON

```json
{
  "sku": "binder-A5-blue",
  "source": "1688",
  "channel": "direct",
  "market": "US",
  "shipping_mode": "air_freight",
  "quote_currency": "CNY",
  "usd_per_quote_currency": 0.14,
  "settlement_currency": "USD",
  "usd_per_settlement_currency": 1,
  "sale_price": 12,
  "platform_pct": 7,
  "creator_pct": 0,
  "royalty_pct": 5,
  "returns_allowance_pct": 6,
  "ads_pct": 8,
  "fulfillment_usd": 2.2,
  "target_margin_pct": 20,
  "us_duty_pct": 15,
  "us_chapter99": true,
  "tiers": [
    {
      "sku": "binder-A5-blue",
      "moq": 50,
      "sellable_units": 48,
      "unit_quote": 29,
      "origin_to_port_usd": 45,
      "first_leg_usd": 100,
      "other_landed_usd": 20
    },
    {
      "sku": "binder-A5-blue",
      "moq": 200,
      "sellable_units": 198,
      "unit_quote": 19,
      "origin_to_port_usd": 50,
      "first_leg_usd": 180,
      "other_landed_usd": 20
    },
    {
      "sku": "binder-A5-blue",
      "moq": 500,
      "sellable_units": 492,
      "unit_quote": 16,
      "origin_to_port_usd": 70,
      "first_leg_usd": 310,
      "other_landed_usd": 28
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
