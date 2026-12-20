---
name: unitcostlab-cross-platform-topic-echo
description: "Cross-Platform Topic Echo & Independent Signal Check — Prioritize topics for research across platforms. Excludes reposts and confirmed cross-posting authors. Check independent repetition across UTC dates, require known authors or see how many additional observations are needed. Offline by default. Optional live_social_query for Monid Reddit, YouTube and TikTok or host-authorized sources, live_reddit_query for authorized Reddit. Mentions do not establish sentiment, sales or purchase intent. ($0.04/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/cross-platform-topic-echo
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: ecommerce-intel
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/cross-platform-topic-echo
  openapi_url: https://api.unitcostlab.com/openapi/cross-platform-topic-echo.json
---

# Cross-Platform Topic Echo & Independent Signal Check

Prioritize topics for research across platforms. Excludes reposts and confirmed cross-posting authors. Check independent repetition across UTC dates, require known authors or see how many additional observations are needed. Offline by default. Optional live_social_query for Monid Reddit, YouTube and TikTok or host-authorized sources, live_reddit_query for authorized Reddit. Mentions do not establish sentiment, sales or purchase intent.

- **Audience**: Creator workflows, product research teams, social listening & editorial agents
- **Domain**: Content Research & Social Listening
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <20ms offline / optional social samples subject to provider latency
- **Live Tool Page**: https://api.unitcostlab.com/tools/cross-platform-topic-echo
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/cross-platform-topic-echo.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-cross-platform-topic-echo": {
      "url": "https://api.unitcostlab.com/mcp/cross-platform-topic-echo",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `analyze_cross_platform_topics`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cross-platform-topic-echo`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cross-platform-topic-echo" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"anchor_terms":["standing desk","desk"],"min_platforms_for_echo":2,"topics":[{"topic_id":"wobble-stability","label":"High-height wobble & stability complaints","aliases":["wobble","shaky","stability","dual motor wobble"]},{"topic_id":"cable-management","label":"Under-desk cable management pain","aliases":["cable tray","cable management","wire clutter"]},{"topic_id":"rgb-led-strip","label":"RGB desk lighting aesthetic","aliases":["rgb strip","led backlight","neon desk"]}],"items":[{"platform":"reddit","id":"rd-101","title":"Why does every 2-leg standing desk wobble at 45 inches?","url":"https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share","engagement":420},{"platform":"reddit","id":"rd-101-dup","title":"Why does every 2-leg standing desk wobble at 45 inches?","url":"https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/","engagement":420},{"platform":"youtube","id":"yt-202","title":"4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements","engagement":18500},{"platform":"tiktok","id":"tt-303","title":"Fixing shaky standing desk monitor wobble in 60 seconds","engagement":9400},{"platform":"reddit","id":"rd-104","title":"Best under-desk cable tray for standing desk wire clutter","engagement":195},{"platform":"youtube","id":"yt-205","title":"Clean Standing Desk Cable Management Guide (2026)","engagement":12000},{"platform":"tiktok","id":"tt-306","title":"Cozy RGB strip desk setup glow-up","engagement":45000}]}'
```

### Example Input JSON

```json
{
  "anchor_terms": [
    "standing desk",
    "desk"
  ],
  "min_platforms_for_echo": 2,
  "topics": [
    {
      "topic_id": "wobble-stability",
      "label": "High-height wobble & stability complaints",
      "aliases": [
        "wobble",
        "shaky",
        "stability",
        "dual motor wobble"
      ]
    },
    {
      "topic_id": "cable-management",
      "label": "Under-desk cable management pain",
      "aliases": [
        "cable tray",
        "cable management",
        "wire clutter"
      ]
    },
    {
      "topic_id": "rgb-led-strip",
      "label": "RGB desk lighting aesthetic",
      "aliases": [
        "rgb strip",
        "led backlight",
        "neon desk"
      ]
    }
  ],
  "items": [
    {
      "platform": "reddit",
      "id": "rd-101",
      "title": "Why does every 2-leg standing desk wobble at 45 inches?",
      "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share",
      "engagement": 420
    },
    {
      "platform": "reddit",
      "id": "rd-101-dup",
      "title": "Why does every 2-leg standing desk wobble at 45 inches?",
      "url": "https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/",
      "engagement": 420
    },
    {
      "platform": "youtube",
      "id": "yt-202",
      "title": "4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements",
      "engagement": 18500
    },
    {
      "platform": "tiktok",
      "id": "tt-303",
      "title": "Fixing shaky standing desk monitor wobble in 60 seconds",
      "engagement": 9400
    },
    {
      "platform": "reddit",
      "id": "rd-104",
      "title": "Best under-desk cable tray for standing desk wire clutter",
      "engagement": 195
    },
    {
      "platform": "youtube",
      "id": "yt-205",
      "title": "Clean Standing Desk Cable Management Guide (2026)",
      "engagement": 12000
    },
    {
      "platform": "tiktok",
      "id": "tt-306",
      "title": "Cozy RGB strip desk setup glow-up",
      "engagement": 45000
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
