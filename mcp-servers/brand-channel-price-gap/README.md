# UnitCostLab — Brand vs channel checkout price and availability (Remote MCP Server)

Use when comparing delivered checkout totals (price, shipping, tax, stock, delivery date) for the same SKU across a brand DTC site and retail channels for single or split orders. Supply brand offer and channels offers (or dated draft order with needed_by date). Returns decision.action and execution.quote_rows showing the cheapest compliant single or split checkout. $0.05/call ($0 on errors). Undated offers are estimates only; no live checkout.

- **MCP Tool Name**: `brand_channel_price_gap`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/brand-channel-price-gap`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/brand-channel-price-gap`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/brand-channel-price-gap.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/brand-channel-price-gap`
- **Category**: Market, Pricing & Content Intel (`Channel pricing`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-brand-channel-price-gap": {
      "url": "https://api.unitcostlab.com/mcp/brand-channel-price-gap",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand` — Brand DTC storefront offer object (SKU, unit price, shipping, tax, stock, delivery date).
- `channels` — Array of competing retail channel offers for the same SKU and pack size.
- `needed_by` — Target delivery deadline in YYYY-MM-DD format used to disqualify slow shipping options.
- `as_of` — Replay instant, default now. Dated quotes require capture and expiry. The offset does not set the destination zone.
- `delivery_time_zone` — IANA destination zone for calendar days. JP defaults to Asia/Tokyo. Omit elsewhere only for unambiguous dates.
- `order` — Instead of brand and channels, send redacted draft orders with needed_by. Quantity is packs. Budget excludes the API fee.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/brand-channel-price-gap \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand":{"seller":"Shopify","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":20,"shipping":0,"status":"deliverable"},"channels":[{"seller":"Partner","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":16,"shipping":1,"status":"deliverable"},{"seller":"Club","variant":"ink-black","pack":2,"postcode":"78701","currency":"USD","checkout":16,"shipping":1,"status":"deliverable","member_only":true}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/brand-channel-price-gap
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/brand-channel-price-gap.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-brand-channel-price-gap
