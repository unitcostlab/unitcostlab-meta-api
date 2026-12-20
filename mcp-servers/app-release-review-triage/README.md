# UnitCostLab — Mobile App Release, Crash & Review Triage (Remote MCP Server)

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id or app_name, and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

Compare version ratings, crashes and billing complaints across app stores ($0.15/call).

- **MCP Tool Name**: `app_release_review_triage`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/app-release-review-triage`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/app-release-review-triage`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/app-release-review-triage`
- **Category**: Software, Mobile & Research (`Mobile release quality`)
- **Pricing**: $0.15 / call (15 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-app-release-review-triage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/app-release-review-triage",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `app_id` — Numeric Apple App Store ID as a string, e.g. 570060128. Supply app_id or app_name.
- `app_name` — Human-readable iOS app name (e.g. "Duolingo") auto-resolved via Apple iTunes Search when app_id is omitted.
- `country` — Two-letter ISO storefront country for both stores, e.g. us or gb. Defaults to us.
- `google_play_id` — Optional matching Android package ID, e.g. com.duolingo. Omit for Apple only. Never inferred from an iOS ID.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/app-release-review-triage \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"app_id":"570060128","country":"us","google_play_id":"com.duolingo"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/app-release-review-triage
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/app-release-review-triage.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-app-release-review-triage
