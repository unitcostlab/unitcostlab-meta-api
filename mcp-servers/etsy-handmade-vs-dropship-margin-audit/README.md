# UnitCostLab — Etsy Handmade Authenticity vs AliExpress/Temu/1688 Dropship Clone & Margin Audit (Remote MCP Server)

Use when auditing whether an Etsy handmade product is genuinely artisan or a 4x+ AliExpress, Temu, or 1688 dropship clone. Requires product_query (optional etsy_url, product_keyword_cn). Returns pack-normalized Etsy unit price, matched AliExpress/Temu/1688/Amazon medians, markup ratio, noise excluded, and dropship verdict. $0.40/call ($0 on errors). Excludes mismatched categories and cheap accessory noise to prevent false dropship flags.

Unit-aligned Etsy vs AliExpress, Temu, 1688 & Amazon dropship clone audit — $0.40/call.

- **MCP Tool Name**: `audit_etsy_handmade_vs_dropship_margin`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/etsy-handmade-vs-dropship-margin-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/etsy-handmade-vs-dropship-margin-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/etsy-handmade-vs-dropship-margin-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/etsy-handmade-vs-dropship-margin-audit`
- **Category**: Trade, Tariffs & Sourcing (`E-Commerce Authenticity, Marketplace Research & Sourcing Arbitrage`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-etsy-handmade-vs-dropship-margin-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/etsy-handmade-vs-dropship-margin-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `product_query` *(required)* — English Etsy product title or niche search query (e.g. "ceramic coffee mug", "leather minimalist wallet").
- `etsy_url` — Optional specific Etsy listing URL to audit its exact price and title against mass-market clones.
- `product_keyword_cn` — Optional Chinese factory keyword to cross-check 1688 wholesale pricing.
- `usd_cny_rate` — Optional explicit USD/CNY FX rate override.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/etsy-handmade-vs-dropship-margin-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_query":"ceramic coffee mug","product_keyword_cn":"陶瓷马克杯"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/etsy-handmade-vs-dropship-margin-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/etsy-handmade-vs-dropship-margin-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-etsy-handmade-vs-dropship-margin-audit
