# UnitCostLab — 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through (Remote MCP Server)

Use before ordering from 1688 or AliExpress under a fixed cash budget to pick the safest CNY/USD MOQ tier after TikTok Shop/Shopee/Amazon fees, creator cuts, freight, and returns. Supply MOQ tiers, retail price, channel fees, FX rate, and cash budget cap. Returns decision.action, optimal MOQ tier, purchase ceiling, and break-even sell-through units. $0.08/call ($0 on errors). Offline quote math only; supply import duties for non-US markets.

- **MCP Tool Name**: `wholesale_1688_moq_margin_room`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/wholesale-1688-moq-margin-room`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/wholesale-1688-moq-margin-room`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/wholesale-1688-moq-margin-room.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/wholesale-1688-moq-margin-room`
- **Category**: Trade, Tariffs & Sourcing (`Cross-border sourcing`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `sku` — Optional internal SKU or product identifier for tracking this wholesale quote batch.
- `source` — Wholesale sourcing platform: 1688 or aliexpress.
- `channel` — Downstream sales channel: direct, tiktok_shop, shopee, or amazon.
- `market` — Destination retail market country code (e.g., US, UK, SG).
- `shipping_mode` — Freight mode for cost modeling: express_air, air_freight, ocean_lcl, or ocean_fcl.
- `quote_currency` — Supplier quote currency: CNY or USD.
- `usd_per_quote_currency` — FX conversion rate expressed as USD per 1 unit of quote_currency (e.g., 0.138 for CNY).
- `settlement_currency` — Three-letter ISO currency code in which the sales channel settles payouts (e.g., USD, GBP, EUR).
- `usd_per_settlement_currency` — FX conversion rate expressed as USD per 1 unit of settlement_currency.
- `sale_price` — Realized price in settlement currency before the itemized fees.
- `platform_pct` — Sales channel commission percentage of retail price.
- `creator_pct` — Affiliate or TikTok creator commission percentage of retail price.
- `royalty_pct` — IP licensing or royalty fee percentage of retail price.
- `returns_allowance_pct` — Expected return/refund loss allowance percentage.
- `ads_pct` — Paid advertising / TACoS spend percentage of retail price.
- `fulfillment_usd` — Per-unit pick/pack/last-mile fulfillment cost in USD.
- `target_margin_pct` — Target net contribution margin percentage required to approve an MOQ tier.
- `sales_cap_units` — Conservative units you expect to sell in the planning window. Unsold inventory has zero recovery value.
- `landed_budget_usd` — Cash available for the entire landed order, before proceeds from sales.
- `us_duty_pct` — Override US customs duty rate percentage when not using default HTS lookup.
- `us_chapter99` — Set true if US Chapter 99 Section 301/additional tariffs apply to the SKU.
- `tiers` — Array of supplier MOQ quote tiers (min_units, unit_price, optional freight/packaging overrides).
- `purchase_files` — Use instead of manual tiers, rates and fees. Supply SKU, source, market, shipping_mode, channel, target margin and landed budget.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/wholesale-1688-moq-margin-room.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-wholesale-1688-moq-margin-room
