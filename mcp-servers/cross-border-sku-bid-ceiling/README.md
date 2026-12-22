# UnitCostLab — Cross-Border Matched SKU Max-FOB Bid Ceiling & Freight Breakeven Pack (Remote MCP Server)

Use before quoting a factory PO or negotiating unit FOB to solve pack-normalized retail ceilings, US tariffs, max FOB bid, and freight cliffs. Requires asin_or_url (optional verified freight, FOB quote, HTS code, quantity). Returns pack-normalized in-stock Amazon/Walmart/Shopping medians, exact max FOB per unit/order, and freight breakeven. $0.60/call ($0 on errors). Separates verified quotes from previews; unconfirmed freight never yields order_ready=true.

Pack-normalized retail benchmark × US tariffs × exact max FOB bid & freight cliff — $0.60/call.

- **MCP Tool Name**: `calculate_cross_border_sku_bid_ceiling`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/cross-border-sku-bid-ceiling`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/cross-border-sku-bid-ceiling`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/cross-border-sku-bid-ceiling.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cross-border-sku-bid-ceiling`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border E-Commerce Sourcing & Procurement Negotiation`)
- **Pricing**: $0.60 / call (60 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cross-border-sku-bid-ceiling": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cross-border-sku-bid-ceiling",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `asin_or_url` *(required)* — 10-character Amazon ASIN (e.g. "B0F3PQHWTZ") or official Amazon product URL.
- `amazon_domain` — Amazon marketplace domain (default "amazon.com").
- `origin_country` — 2-letter ISO country of origin for tariff calculation (default "CN").
- `hts_code` — Optional 10-digit US HTS code to lock exact USITC tariff stack.
- `product_keyword_cn` — Optional Chinese keyword to pull live 1688 wholesale factory price benchmarks.
- `alibaba_1688_url` — Optional specific 1688 listing URL for exact supplier quote comparison.
- `quantity` — Order quantity in comparable sellable units (default 500).
- `target_margin_pct` — Target net profit margin percentage on retail price (default 25).
- `referral_fee_pct` — Marketplace referral fee percentage (default 15; set 0 for direct/custom fee basis).
- `acos_pct` — Target advertising cost of sales (ACoS) percentage (default 10).
- `returns_allowance_pct` — Returns and defect allowance percentage (default 3).
- `verified_freight_per_unit_usd` — Confirmed freight-forwarder cost per comparable unit in USD; omit for assumption-based scenario preview.
- `verified_fulfillment_per_unit_usd` — Optional confirmed fulfillment/FBA fee override per comparable unit in USD.
- `verified_supplier_fob_usd` — Optional confirmed supplier FOB quote per comparable unit in USD.
- `verified_duty_rate_pct` — Optional verified ad-valorem duty rate override (%) for deterministic bid calculation.
- `other_variable_per_unit_usd` — Optional other fixed per-unit variable costs (packaging, inspection, prep) in USD (default 0).
- `pack_units` — Optional explicit pack size override when normalizing multi-pack listings to comparable unit prices.
- `usd_cny_rate` — Optional explicit USD/CNY FX rate override.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/cross-border-sku-bid-ceiling \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"asin_or_url":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/cross-border-sku-bid-ceiling
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/cross-border-sku-bid-ceiling.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cross-border-sku-bid-ceiling
