# UnitCostLab — Brand vs channel checkout price and availability (Remote MCP Server)

Compare public checkout totals for a matching SKU and pack. Undated offers are estimates. Use order and needed_by for whole-cart or split purchases from dated draft orders and delivery promises. Read decision.action and execution.quote_rows.

- **MCP Tool Name**: `brand_channel_price_gap`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/brand-channel-price-gap`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/brand-channel-price-gap`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/brand-channel-price-gap.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/brand-channel-price-gap`
- **Category**: Market, Pricing & Content Intel (`Channel pricing`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-brand-channel-price-gap
