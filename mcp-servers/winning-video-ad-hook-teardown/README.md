# UnitCostLab — Winning Competitor Video Ad Library & Spoken 3-Second Hook Teardown (Remote MCP Server)

Use when tearing down competitor winning video ads across Meta Ad Library, TikTok, Reels, and YouTube to inspect 30d+ longevity and real spoken hooks. Requires brand_or_keyword (optional country and up to 3 video URLs/ad IDs). Returns active Meta/TikTok ad counts, 30d+ winner longevity, capped real spoken transcripts, 3-second hook patterns, and CTAs. $0.50/call ($0 on errors). Caps transcript extraction at <=3 per call and never fabricates scripts when captions are empty.

Longest-running Meta/TikTok ads × real spoken video hook teardown (capped <=3) — $0.50/call.

- **MCP Tool Name**: `teardown_winning_video_ad_hooks`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/winning-video-ad-hook-teardown`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/winning-video-ad-hook-teardown`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/winning-video-ad-hook-teardown.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/winning-video-ad-hook-teardown`
- **Category**: Market, Pricing & Business Identity (`Performance Marketing & Paid Social Creative Intelligence`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-winning-video-ad-hook-teardown": {
      "url": "https://api.unitcostlab.com/mcp/recipes/winning-video-ad-hook-teardown",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_or_keyword` *(required)* — Competitor brand name or product keyword to pull active Meta & TikTok ads (e.g. "AG1", "Ridge Wallet", "Oura Ring").
- `country` — 2-letter target ad market country code (default "US").
- `facebook_ad_id` — Optional specific Meta Ad Library ID to inspect details and extract spoken video transcript.
- `tiktok_video_url` — Optional TikTok ad/video URL for spoken transcript hook teardown.
- `instagram_reel_url` — Optional Instagram Reel URL for spoken transcript hook teardown.
- `youtube_video_url` — Optional YouTube Shorts/video ad URL for spoken selling-points transcript extraction.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/winning-video-ad-hook-teardown \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_or_keyword":"Ridge Wallet","country":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/winning-video-ad-hook-teardown
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/winning-video-ad-hook-teardown.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-winning-video-ad-hook-teardown
