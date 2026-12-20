# UnitCostLab — China Viral Trend to Global Retail Arbitrage Radar (Remote MCP Server)

Use when scouting viral Chinese products on Xiaohongshu, Douyin Mall and 1688 for cross-border retail gaps on Walmart and Google Shopping. Requires cn_keyword (Chinese term) and en_keyword (English term). Fuses Xiaohongshu engagement, Douyin 30-day sales, 1688 wholesale quotes and overseas medians into an arbitrage multiple. $0.50/call ($0 on errors). Not for single-listing landed-cost audits or domestic spread checks.

Xiaohongshu × Douyin × 1688 vs overseas retail arbitrage multiple — $0.50/call ($0 on errors).

- **MCP Tool Name**: `scan_cn_to_global_product_arbitrage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/cn-to-global-product-arbitrage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/cn-to-global-product-arbitrage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/cn-to-global-product-arbitrage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cn-to-global-product-arbitrage`
- **Category**: Trade, Tariffs & Sourcing (`Cross-Border Product Discovery & Supply Arbitrage`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cn-to-global-product-arbitrage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cn-to-global-product-arbitrage",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `cn_keyword` *(required)* — Chinese product or trend keyword (e.g. "磁吸支架" or "便携咖啡机") for Xiaohongshu, Douyin Mall and 1688 search.
- `en_keyword` *(required)* — English global retail equivalent keyword (e.g. "magnetic phone stand") for Amazon, Walmart and Google Shopping.
- `fx_cny_per_usd` — CNY per USD exchange rate used to convert 1688/Douyin factory prices to USD (default 7.2).
- `amazon_domain` — Target Amazon marketplace domain (default "amazon.com").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/cn-to-global-product-arbitrage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"cn_keyword":"磁吸手机支架","en_keyword":"magnetic phone stand desk","fx_cny_per_usd":7.2,"amazon_domain":"amazon.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/cn-to-global-product-arbitrage
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/cn-to-global-product-arbitrage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cn-to-global-product-arbitrage
