# UnitCostLab — App release review triage by region and platform (Remote MCP Server)

Use before expanding a phased iOS App Store or Google Play rollout to triage version/region 1-star complaints with App Store Connect exports and crashed-session counts. Supply app_id and store review batches (plus optional rollout/crash exports and keywords). Returns release-specific regression buckets and rollout hold signals before bad builds hit 100%. $0.05/call ($0 on errors). Reviews alone never authorize rollout expansion without telemetry.

- **MCP Tool Name**: `app_market_review_triage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/app-market-review-triage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/app-market-review-triage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/app-market-review-triage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/app-market-review-triage`
- **Category**: DevSecOps, Mobile & RAG (`Mobile releases`)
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
- `rollout` — Instead of stores, check two territories on one iOS release. Use exports and window end within 24h.
- `keywords` — Optional symptom or feature keywords (e.g., crash, login, payment) to bucket complaints.
- `verify_ios_versions` — Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/app-market-review-triage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"app_id":"design-notes","stores":[{"platform":"ios","version":"3.2","country":"US","release_id":"R7","features":["sync","offline"],"reviews":[{"id":"us-0","version":"3.2","rating":5,"body":"Works"},{"id":"us-1","version":"3.2","rating":4,"body":"Works"},{"id":"us-2","version":"3.2","rating":3,"body":"Works"},{"id":"us-3","version":"3.2","rating":1,"body":"Sync crash"},{"id":"us-4","version":"3.2","rating":5,"body":"Works"}]},{"platform":"ios","version":"3.2","country":"JP","release_id":"R7","features":["sync","offline"],"reviews":[{"id":"jp-0","version":"3.2","rating":2,"body":"Sync"},{"id":"jp-1","version":"3.2","rating":2,"body":"Sync"},{"id":"jp-2","version":"3.2","rating":2,"body":"Sync"},{"id":"jp-3","version":"3.2","rating":5,"body":"Sync"},{"id":"jp-4","version":"3.2","rating":5,"body":"Sync"}]}],"min_reviews":5}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/app-market-review-triage
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/app-market-review-triage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-app-market-review-triage
