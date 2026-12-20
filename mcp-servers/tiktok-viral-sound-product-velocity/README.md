# UnitCostLab — TikTok Viral Hashtag & Product Inflection Velocity Tracker (Remote MCP Server)

Use when checking whether a TikTok product hashtag is accelerating into mainstream search demand or already plateauing. Requires hashtag and product_keyword (optional country, time_window, creator_handle, creator_user_id). Fuses TikTok hashtag posts, trending-board rank, Google Trends spillover and creator milestones into a velocity verdict. $0.40/call ($0 on errors). Not for single-creator fake-follower CPM audits or China 1688 factory cost sourcing.

TikTok hashtag posts × trending boards × Google Trends spillover velocity — $0.40/call.

- **MCP Tool Name**: `track_tiktok_viral_product_velocity`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/tiktok-viral-sound-product-velocity`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/tiktok-viral-sound-product-velocity`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/tiktok-viral-sound-product-velocity.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/tiktok-viral-sound-product-velocity`
- **Category**: Market, Pricing & Business Identity (`Social Commerce & Trend Intelligence`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-tiktok-viral-sound-product-velocity": {
      "url": "https://api.unitcostlab.com/mcp/recipes/tiktok-viral-sound-product-velocity",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `hashtag` *(required)* — TikTok product or viral trend hashtag with or without leading # (e.g. "tiktokmademebuyit" or "ledfacemask").
- `product_keyword` *(required)* — Matching Google Trends consumer search keyword to measure off-platform spillover (e.g. "led face mask").
- `country` — Two-letter ISO market code for TikTok trending boards and Google Trends (default "US").
- `time_window` — TikTok trending hashtag ranking window: 7d, 30d or 90d (default "30d").
- `creator_handle` — Optional lead TikTok Shop creator handle (without @) pushing the trend.
- `creator_user_id` — Optional numeric TikTok creator user_id to pull historical follower milestones via TikHub.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/tiktok-viral-sound-product-velocity \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"hashtag":"ledfacemask","product_keyword":"led face mask","country":"US","time_window":"30d"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/tiktok-viral-sound-product-velocity
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/tiktok-viral-sound-product-velocity.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-tiktok-viral-sound-product-velocity
