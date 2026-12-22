---
name: unitcostlab-winning-video-ad-hook-teardown
description: "Winning Competitor Video Ad Library & Spoken 3-Second Hook Teardown — Use when tearing down competitor winning video ads across Meta Ad Library, TikTok, Reels, and YouTube to inspect 30d+ longevity and real spoken hooks. Requires brand_or_keyword (optional country and up to 3 video URLs/ad IDs). Returns active Meta/TikTok ad counts, 30d+ winner longevity, capped real spoken transcripts, 3-second hook patterns, and CTAs. $0.50/call ($0 on errors). Caps transcript extraction at <=3 per call and never fabricates scripts when captions are empty."
homepage: https://api.unitcostlab.com/recipes/winning-video-ad-hook-teardown
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/winning-video-ad-hook-teardown
  openapi_url: https://api.unitcostlab.com/openapi/recipes/winning-video-ad-hook-teardown.json
---

# Winning Competitor Video Ad Library & Spoken 3-Second Hook Teardown

Use when tearing down competitor winning video ads across Meta Ad Library, TikTok, Reels, and YouTube to inspect 30d+ longevity and real spoken hooks. Requires brand_or_keyword (optional country and up to 3 video URLs/ad IDs). Returns active Meta/TikTok ad counts, 30d+ winner longevity, capped real spoken transcripts, 3-second hook patterns, and CTAs. $0.50/call ($0 on errors). Caps transcript extraction at <=3 per call and never fabricates scripts when captions are empty.

- **Audience**: DTC media buyers, creative strategists, and growth agencies decoding longest-running competitor video ads across Meta, TikTok, Reels, and YouTube
- **Domain**: Performance Marketing & Paid Social Creative Intelligence
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–28s live Meta/TikTok ad libraries × capped spoken video transcript teardown
- **Live Tool Page**: https://api.unitcostlab.com/recipes/winning-video-ad-hook-teardown
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/winning-video-ad-hook-teardown.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-winning-video-ad-hook-teardown": {
      "url": "https://api.unitcostlab.com/mcp/recipes/winning-video-ad-hook-teardown",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `teardown_winning_video_ad_hooks`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/winning-video-ad-hook-teardown`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/winning-video-ad-hook-teardown" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"brand_or_keyword":"Ridge Wallet","country":"US"}'
```

### Example Input JSON

```json
{
  "brand_or_keyword": "Ridge Wallet",
  "country": "US"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
