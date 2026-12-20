# UnitCostLab — Cross-Platform Topic Echo & Independent Signal Check (Remote MCP Server)

Prioritize topics for research across platforms. Excludes reposts and confirmed cross-posting authors. Check independent repetition across UTC dates, require known authors or see how many additional observations are needed. Offline by default. Optional live_social_query for Monid Reddit, YouTube and TikTok or host-authorized sources, live_reddit_query for authorized Reddit. Mentions do not establish sentiment, sales or purchase intent.

- **MCP Tool Name**: `analyze_cross_platform_topics`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cross-platform-topic-echo`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cross-platform-topic-echo`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cross-platform-topic-echo.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cross-platform-topic-echo`
- **Category**: Market, Pricing & Content Intel (`Content Research & Social Listening`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cross-platform-topic-echo": {
      "url": "https://api.unitcostlab.com/mcp/cross-platform-topic-echo",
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
curl -X POST https://api.unitcostlab.com/v1/cross-platform-topic-echo \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"anchor_terms":["standing desk","desk"],"min_platforms_for_echo":2,"topics":[{"topic_id":"wobble-stability","label":"High-height wobble & stability complaints","aliases":["wobble","shaky","stability","dual motor wobble"]},{"topic_id":"cable-management","label":"Under-desk cable management pain","aliases":["cable tray","cable management","wire clutter"]},{"topic_id":"rgb-led-strip","label":"RGB desk lighting aesthetic","aliases":["rgb strip","led backlight","neon desk"]}],"items":[{"platform":"reddit","id":"rd-101","title":"Why does every 2-leg standing desk wobble at 45 inches?","url":"https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/?utm_source=share","engagement":420},{"platform":"reddit","id":"rd-101-dup","title":"Why does every 2-leg standing desk wobble at 45 inches?","url":"https://www.reddit.com/r/StandingDesk/comments/abc1/wobble/","engagement":420},{"platform":"youtube","id":"yt-202","title":"4-Leg vs 2-Leg Standing Desk Stability Test — Real Wobble Measurements","engagement":18500},{"platform":"tiktok","id":"tt-303","title":"Fixing shaky standing desk monitor wobble in 60 seconds","engagement":9400},{"platform":"reddit","id":"rd-104","title":"Best under-desk cable tray for standing desk wire clutter","engagement":195},{"platform":"youtube","id":"yt-205","title":"Clean Standing Desk Cable Management Guide (2026)","engagement":12000},{"platform":"tiktok","id":"tt-306","title":"Cozy RGB strip desk setup glow-up","engagement":45000}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/cross-platform-topic-echo
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cross-platform-topic-echo
