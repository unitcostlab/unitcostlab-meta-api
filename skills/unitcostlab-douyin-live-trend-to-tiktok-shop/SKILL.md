---
name: unitcostlab-douyin-live-trend-to-tiktok-shop
description: "Douyin Live Breakout to TikTok Shop Arbitrage Scanner — Use when spotting China Douyin live-stream breakouts (抖音直播/1688选品) for TikTok Shop with 1688 FOB and US velocity. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict. $0.55/call ($0 on errors). Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits."
homepage: https://api.unitcostlab.com/recipes/douyin-live-trend-to-tiktok-shop
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/douyin-live-trend-to-tiktok-shop
  openapi_url: https://api.unitcostlab.com/openapi/recipes/douyin-live-trend-to-tiktok-shop.json
---

# Douyin Live Breakout to TikTok Shop Arbitrage Scanner

Use when spotting China Douyin live-stream breakouts (抖音直播/1688选品) for TikTok Shop with 1688 FOB and US velocity. Requires cn_keyword and en_keyword (optional target_us_retail_usd, target_country, tiktok_creator_handle). Fuses live Douyin live SKUs, 1688 factory medians, Google Trends slope and creator reach into an arbitrage verdict. $0.55/call ($0 on errors). Not for Amazon ASIN FBA fee calculation or Xiaohongshu seeding audits.

- **Audience**: TikTok Shop sellers, cross-border DTC buyers, and MCN sourcing leads
- **Domain**: Social Commerce & Cross-Border Sourcing
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 8–30s live CN-to-US social commerce fusion
- **Live Tool Page**: https://api.unitcostlab.com/recipes/douyin-live-trend-to-tiktok-shop
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/douyin-live-trend-to-tiktok-shop.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-douyin-live-trend-to-tiktok-shop": {
      "url": "https://api.unitcostlab.com/mcp/recipes/douyin-live-trend-to-tiktok-shop",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `scan_douyin_live_to_tiktok_shop`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/douyin-live-trend-to-tiktok-shop`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/douyin-live-trend-to-tiktok-shop" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"cn_keyword":"磁吸充电宝","en_keyword":"magnetic power bank","target_us_retail_usd":34.99,"target_country":"us"}'
```

### Example Input JSON

```json
{
  "cn_keyword": "磁吸充电宝",
  "en_keyword": "magnetic power bank",
  "target_us_retail_usd": 34.99,
  "target_country": "us"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
