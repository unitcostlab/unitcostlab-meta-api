# UnitCostLab — US Retail Channel Arbitrage & Sourcing Benchmark (Remote MCP Server)

Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping. Supply one UPC/GTIN, exact model number, or Amazon product URL. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

Compare Amazon, Walmart and Google Shopping unit prices and a 1688 sourcing ceiling ($0.20/call).

- **MCP Tool Name**: `retail_channel_arbitrage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/retail-channel-arbitrage`
- **Category**: Market, Pricing & Business Identity (`US retail price comparison`)
- **Pricing**: $0.20 / call (20 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-retail-channel-arbitrage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `upc_or_model` *(required)* — One UPC/GTIN including check digit, exact alphanumeric model (e.g. fx-991CW), or official Amazon product URL. US retail only.
- `hts_code` — Optional 10-digit US HTS for a China-origin scenario. Otherwise only unique local product hints qualify.
- `quantity` — Number of individual items to import for 1688 tiers and US customs fees. Defaults to 500.
- `freight_usd` — Total ocean LCL freight in USD for the order. Required for a conditional FOB ceiling.
- `target_margin_pct` — Target contribution as a percentage of the lowest matched unit ask. Defaults to 25%.
- `selling_fee_pct` — Selling and payment fees as a percentage of revenue. Defaults to 15%.
- `fulfillment_per_unit_usd` — USD fulfillment and other non-import costs per unit. Defaults to zero, so omitted costs reduce headroom.
- `alibaba_1688_url` — Optional canonical https://detail.1688.com/offer/123456789.html product URL without query or fragment.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"upc_or_model":"fx-991CW"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/retail-channel-arbitrage
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/retail-channel-arbitrage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-retail-channel-arbitrage
