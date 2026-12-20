---
name: unitcostlab-app-release-review-triage
description: "Mobile App Release, Crash & Review Triage — Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id or app_name, and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis."
homepage: https://api.unitcostlab.com/recipes/app-release-review-triage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/app-release-review-triage
  openapi_url: https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json
---

# Mobile App Release, Crash & Review Triage

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id or app_name, and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

- **Audience**: Mobile QA, product and app store operations teams
- **Domain**: Mobile release quality
- **Pricing**: 15 credits (`$0.15` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live
- **Live Tool Page**: https://api.unitcostlab.com/recipes/app-release-review-triage
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-app-release-review-triage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/app-release-review-triage",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `app_release_review_triage`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/app-release-review-triage`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/app-release-review-triage" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"app_id":"570060128","country":"us","google_play_id":"com.duolingo"}'
```

### Example Input JSON

```json
{
  "app_id": "570060128",
  "country": "us",
  "google_play_id": "com.duolingo"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
