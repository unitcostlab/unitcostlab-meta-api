---
name: unitcostlab-creator-ip-funnel-conservation-audit
description: "Creator Economy IP Monetization Funnel Conservation & Multi-Platform Moat Audit — Use when valuing a creator media IP to measure single-platform deplatforming risk, owned-IP moats, and Patreon/Substack conversion. Requires creator_name and handle (optional patreon_username, substack_publication, domain). Returns Hill effective platform count (1D), single-platform risk, funnel conservation, and Manski bounds for hidden paid counts. $0.50/call ($0 on errors). Creator IP durability and funnel audit only; not legal valuation or ad placement."
homepage: https://api.unitcostlab.com/recipes/creator-ip-funnel-conservation-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/creator-ip-funnel-conservation-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/creator-ip-funnel-conservation-audit.json
---

# Creator Economy IP Monetization Funnel Conservation & Multi-Platform Moat Audit

Use when valuing a creator media IP to measure single-platform deplatforming risk, owned-IP moats, and Patreon/Substack conversion. Requires creator_name and handle (optional patreon_username, substack_publication, domain). Returns Hill effective platform count (1D), single-platform risk, funnel conservation, and Manski bounds for hidden paid counts. $0.50/call ($0 on errors). Creator IP durability and funnel audit only; not legal valuation or ad placement.

- **Audience**: Media investors, creator M&A buyers, and brand partners auditing cross-platform IP durability and paid-funnel conversion
- **Domain**: Creator M&A, Sponsorship Diligence & Platform Deplatforming Risk
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–20s live cross-platform profiles × Patreon × Substack × YouTube × Spotify/web
- **Live Tool Page**: https://api.unitcostlab.com/recipes/creator-ip-funnel-conservation-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/creator-ip-funnel-conservation-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-creator-ip-funnel-conservation-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/creator-ip-funnel-conservation-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_creator_ip_funnel_conservation`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/creator-ip-funnel-conservation-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/creator-ip-funnel-conservation-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"creator_name":"Kurzgesagt","handle":"kurzgesagt","primary_platform":"youtube","patreon_username":"kurzgesagt"}'
```

### Example Input JSON

```json
{
  "creator_name": "Kurzgesagt",
  "handle": "kurzgesagt",
  "primary_platform": "youtube",
  "patreon_username": "kurzgesagt"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
