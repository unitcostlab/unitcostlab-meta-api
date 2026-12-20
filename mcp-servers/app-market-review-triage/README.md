# UnitCostLab — App release review triage by region and platform (Remote MCP Server)

Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry.

Fetch iOS reviews by app ID or triage version complaints and rollout crashes ($0.05/call).

- **MCP Tool Name**: `app_market_review_triage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/app-market-review-triage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/app-market-review-triage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/app-market-review-triage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/app-market-review-triage`
- **Category**: Software, Mobile & Research (`Mobile releases`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-app-market-review-triage": {
      "url": "https://api.unitcostlab.com/mcp/app-market-review-triage",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `app_id` *(required)* — App Store numeric/bundle ID or Google Play package name being triaged.
- `stores` — Array of store review batches grouped by platform (ios/android), country/region, and app version.
- `min_reviews` — Minimum review volume per version/region bucket before triggering a triage alert.
- `review_feed` — For live_ios_reviews only. Apple RSS by default. Explicit monid uses the configured connector for reviews and Apple Lookup for versions. No silent fallback.
- `live_ios_reviews` — Fetch Apple Lookup and the newest RSS page for one or two ISO country codes such as ["US"]. Numeric app_id. Omit stores, rollout and verify_ios_versions.
- `rollout` — Instead of stores, check two territories on one iOS release. Use exports and window end within 24h.
- `keywords` — Optional complaint terms such as crash or login. Live mode accepts up to five terms of 40 characters each.
- `verify_ios_versions` — Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/app-market-review-triage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"app_id":"design-notes","stores":[{"platform":"ios","country":"US","version":"3.2","reviews":[{"id":"us-0","version":"3.2","rating":5,"body":"Works"}]}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/app-market-review-triage
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/app-market-review-triage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-app-market-review-triage
