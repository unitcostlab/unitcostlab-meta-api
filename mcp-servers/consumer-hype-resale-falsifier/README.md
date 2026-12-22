# UnitCostLab — Consumer Product Viral Hype vs Completed Resale Reality Falsifier (Remote MCP Server)

Use when testing whether viral consumer hardware buzz is durable demand or a resale-collapse bubble across US or CN markets. Requires product_keyword (optional market US/CN, retail_msrp_usd). Returns noise-filtered resale retention, condition-stratified Simpson check, hype d-prime/bias, and Manski bounds. $0.50/call ($0 on errors). Consumer resale and hype-falsification only; not grading or authentication.

Completed resale vs retail & social hype with Simpson & Manski bounds — $0.50/call.

- **MCP Tool Name**: `falsify_consumer_hype_vs_resale`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/consumer-hype-resale-falsifier`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/consumer-hype-resale-falsifier`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/consumer-hype-resale-falsifier.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/consumer-hype-resale-falsifier`
- **Category**: Market, Pricing & Business Identity (`Consumer Hardware Demand Verification & Resale Value Intelligence`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-consumer-hype-resale-falsifier": {
      "url": "https://api.unitcostlab.com/mcp/recipes/consumer-hype-resale-falsifier",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `product_keyword` *(required)* — Consumer hardware or branded product name to audit (e.g. "Sony WH-1000XM5", "Apple Vision Pro", "Dyson Airwrap").
- `market` — Target consumer resale and social market: "US" (eBay/Amazon/Reddit/YouTube) or "CN" (JD/Bilibili/Zhihu/Xiaohongshu/Xianyu).
- `product_keyword_cn` — Optional Chinese product keyword used when market is "CN" (defaults to product_keyword).
- `retail_msrp_usd` — Optional known retail MSRP in USD (or local currency equivalent in CN mode) to anchor resale retention.
- `include_xianyu_deep_scan` — Optional flag in CN mode to also query live second-hand Xianyu resale listings (slower live fetch).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/consumer-hype-resale-falsifier \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_keyword":"Sony WH-1000XM5","market":"US","retail_msrp_usd":399}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/consumer-hype-resale-falsifier
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/consumer-hype-resale-falsifier.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-consumer-hype-resale-falsifier
