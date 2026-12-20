# UnitCostLab — Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit (Remote MCP Server)

Use when auditing a brand SKU for MAP violations, unauthorized sellers, gray-market cuts and 1688 leaks. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available. $0.50/call ($0 on errors). For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.

Audit SKU prices, MAP undercuts and seller evidence across retail channels — $0.50/call.

- **MCP Tool Name**: `detect_brand_channel_price_leak`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/brand-counterfeit-channel-leak`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/brand-counterfeit-channel-leak.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/brand-counterfeit-channel-leak`
- **Category**: Compliance, Identity & Public Alerts (`Brand Protection & Channel Compliance`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-brand-counterfeit-channel-leak": {
      "url": "https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_name` *(required)* — Official brand name to audit for MAP policy enforcement and unauthorized sellers (e.g. "Stanley").
- `product_query` *(required)* — Specific SKU name or model string to scan for MAP violations (e.g. "Stanley Quencher 40oz").
- `map_price_usd` *(required)* — Authorized Minimum Advertised Price (MAP) in USD used to compute channel undercut severity.
- `asin` — Optional 10-character Amazon US ASIN or Amazon product URL to pull live BuyBox and third-party seller offer counts.
- `cn_wholesale_query` — Optional Chinese 1688 search keyword to check for unauthorized factory overruns or knockoffs.
- `previous_report_id` — Optional prior R33 report_id to compute delta changes in MAP violations and worst undercut.
- `compare_previous` — When true, automatically compares against the latest cached R33 snapshot for this brand/SKU.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/brand-counterfeit-channel-leak \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_name":"Stanley","product_query":"Stanley Quencher H2.0 40oz","map_price_usd":45,"cn_wholesale_query":"史丹利 保温杯 40oz"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/brand-counterfeit-channel-leak
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/brand-counterfeit-channel-leak.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-brand-counterfeit-channel-leak
