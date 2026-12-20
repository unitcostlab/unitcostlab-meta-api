# UnitCostLab — 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through (Remote MCP Server)

Choose a same-SKU order under a landed cash budget and sales cap. Read decision.action, target units and break-even sales after freight, losses, commissions and returns. US quotes use the reverse FOB engine. Supply import costs for other markets.

- **MCP Tool Name**: `wholesale_1688_moq_margin_room`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/wholesale-1688-moq-margin-room.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/wholesale-1688-moq-margin-room`
- **Category**: Trade, Tariffs & Sourcing (`Cross-border sourcing`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-wholesale-1688-moq-margin-room": {
      "url": "https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"sku":"binder-A5-blue","source":"1688","channel":"direct","market":"US","shipping_mode":"air_freight","quote_currency":"CNY","usd_per_quote_currency":0.14,"settlement_currency":"USD","usd_per_settlement_currency":1,"sale_price":12,"platform_pct":7,"creator_pct":0,"royalty_pct":5,"returns_allowance_pct":6,"ads_pct":8,"fulfillment_usd":2.2,"target_margin_pct":20,"us_duty_pct":15,"us_chapter99":true,"tiers":[{"sku":"binder-A5-blue","moq":50,"sellable_units":48,"unit_quote":29,"origin_to_port_usd":45,"first_leg_usd":100,"other_landed_usd":20},{"sku":"binder-A5-blue","moq":200,"sellable_units":198,"unit_quote":19,"origin_to_port_usd":50,"first_leg_usd":180,"other_landed_usd":20},{"sku":"binder-A5-blue","moq":500,"sellable_units":492,"unit_quote":16,"origin_to_port_usd":70,"first_leg_usd":310,"other_landed_usd":28}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/wholesale-1688-moq-margin-room
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-wholesale-1688-moq-margin-room
