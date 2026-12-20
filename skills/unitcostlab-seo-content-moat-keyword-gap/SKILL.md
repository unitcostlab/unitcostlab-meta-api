---
name: unitcostlab-seo-content-moat-keyword-gap
description: "AI-Resistant High-Value SEO Keyword Gap Blueprint — Use when prioritizing SEO keywords that a domain can actually rank for without being cannibalized by Google AI Overviews. Requires domain and 1–3 keywords (optional country). Fuses Ahrefs keyword volume/KD/CPC, Domain Rating, Google AI Overview and Trends into a winnable keyword blueprint. $0.55/call ($0 on errors). Not for multi-model brand Share-of-Voice or expired-domain PBN acquisition checks."
homepage: https://api.unitcostlab.com/recipes/seo-content-moat-keyword-gap
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/seo-content-moat-keyword-gap
  openapi_url: https://api.unitcostlab.com/openapi/recipes/seo-content-moat-keyword-gap.json
---

# AI-Resistant High-Value SEO Keyword Gap Blueprint

Use when prioritizing SEO keywords that a domain can actually rank for without being cannibalized by Google AI Overviews. Requires domain and 1–3 keywords (optional country). Fuses Ahrefs keyword volume/KD/CPC, Domain Rating, Google AI Overview and Trends into a winnable keyword blueprint. $0.55/call ($0 on errors). Not for multi-model brand Share-of-Voice or expired-domain PBN acquisition checks.

- **Audience**: Heads of SEO, content strategists, and SaaS demand-gen teams
- **Domain**: SEO & Content Moat Strategy
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–18s live Ahrefs × Google AI Overview × Trends audit
- **Live Tool Page**: https://api.unitcostlab.com/recipes/seo-content-moat-keyword-gap
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/seo-content-moat-keyword-gap.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-seo-content-moat-keyword-gap": {
      "url": "https://api.unitcostlab.com/mcp/recipes/seo-content-moat-keyword-gap",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `find_ai_resistant_seo_keyword_gaps`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/seo-content-moat-keyword-gap`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/seo-content-moat-keyword-gap" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"linear.app","keywords":["issue tracking software","sprint planning tool"],"country":"us"}'
```

### Example Input JSON

```json
{
  "domain": "linear.app",
  "keywords": [
    "issue tracking software",
    "sprint planning tool"
  ],
  "country": "us"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
