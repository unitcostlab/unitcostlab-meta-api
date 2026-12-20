# UnitCostLab — Douyin Live Breakout to TikTok Shop Arbitrage Scanner (Remote MCP Server)

Use when spotting China Douyin live-stream breakout products to launch on TikTok Shop with 1688 costs and US search velocity. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict. $0.55/call ($0 on errors). Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits.

Douyin Live SKUs × 1688 FOB × Google Trends × TikTok Shop arbitrage audit — $0.55/call.

- **MCP Tool Name**: `scan_douyin_live_to_tiktok_shop`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/douyin-live-trend-to-tiktok-shop`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/douyin-live-trend-to-tiktok-shop`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/douyin-live-trend-to-tiktok-shop.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/douyin-live-trend-to-tiktok-shop`
- **Category**: Trade, Tariffs & Sourcing (`Social Commerce & Cross-Border Sourcing`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-douyin-live-trend-to-tiktok-shop": {
      "url": "https://api.unitcostlab.com/mcp/recipes/douyin-live-trend-to-tiktok-shop",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `cn_keyword` *(required)* — Chinese Douyin live-commerce and 1688 search phrase (e.g. "磁吸充电宝" or "筋膜枪").
- `en_keyword` *(required)* — English overseas demand keyword for Google Trends velocity check (e.g. "magnetic power bank").
- `target_us_retail_usd` — Caller target in USD, used only for comparison with independently observed retail prices (default 29.99).
- `target_country` — Two-letter lowercase ISO country code for Google Trends demand probe (default "us").
- `tiktok_creator_handle` — Optional TikTok Shop creator handle (without @) to benchmark live affiliate conversion capacity.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/douyin-live-trend-to-tiktok-shop \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"cn_keyword":"磁吸充电宝","en_keyword":"magnetic power bank","target_us_retail_usd":34.99,"target_country":"us"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/douyin-live-trend-to-tiktok-shop
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/douyin-live-trend-to-tiktok-shop.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-douyin-live-trend-to-tiktok-shop
