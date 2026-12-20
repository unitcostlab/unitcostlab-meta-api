# UnitCostLab — Cross-Platform Topic Echo & Independent Signal Check (Remote MCP Server)

Use when checking if a trend is genuinely echoing across Reddit, YouTube, TikTok, or X instead of duplicate reposts by the same author/affiliate. Supply multi-platform post items (platform, author, timestamp, text) or optional live query. Returns deduplicated topic groups, independent UTC-day echo counts, and needed observations. $0.04/call ($0 on errors). Mentions do not prove sentiment or sales; offline by default.

- **MCP Tool Name**: `analyze_cross_platform_topics`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cross-platform-topic-echo`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cross-platform-topic-echo`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cross-platform-topic-echo.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cross-platform-topic-echo`
- **Category**: Market, Pricing & Content Intel (`Content Research & Social Listening`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `research_plan` — Offline allocation for a next research batch. Requires an authorized 2–31 day UTC window, opaque author and source identifiers. Rates and budget in the same currency minor units.
- `response_detail` — Auto keeps large batches under 12 KiB using sample indexes and, if needed, compact_topics. Full retains the expanded topics array.
- `anchor_terms` — Optional product/category anchor terms; when provided, only items mentioning at least one anchor count.
- `topics` — Candidate topics with alias/synonym arrays. If omitted, recurring multi-platform keywords are auto-discovered.
- `min_platforms_for_echo` — Minimum number of distinct platforms required to classify a topic as a confirmed cross-platform echo.
- `min_items_per_platform` — Required independent matches on each qualifying platform. Set to 2 or more to require repetition.
- `require_known_authors` — Count only records with an author key after deduplication. Use anonymous keys, never personal details.
- `min_distinct_days_per_platform` — Distinct UTC dates per platform. One vote per author. Research plans match authors to shared days. Other checks use first matching dates.
- `window` — Inclusive UTC publication dates. Missing or ambiguous timestamps are excluded and counted separately.
- `items` — Post array or authorized de-identified CSV/TSV. Author ID is platform-local. Author Key links sources across platforms. Supports Network, Post ID, Date or created_utc, Country, Title or Text, Original ID or Media SHA256. Indexes start at the first data record.
- `live_social_query` — Opt in to the configured sample, e.g. Monid SFT Reddit, YouTube and TikTok or up to three host-authorized sources. Only this query is sent. Up to 10 posts per source.
- `live_reddit_query` — Reddit-only search. Requires host-authorized access. No automatic fallback to other sources.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/cross-platform-topic-echo.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cross-platform-topic-echo
