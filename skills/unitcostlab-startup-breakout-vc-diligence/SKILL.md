---
name: unitcostlab-startup-breakout-vc-diligence
description: "Early-Stage Startup Breakout & VC Diligence Pack — Use when screening early-stage startups for VC diligence to fuse breakout growth signals, YC/Wellfound and traffic. Requires domain and company_name (optional yc_slug, wellfound_slug). Joins startup breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score. $0.75/call ($0 on errors). Not for public-equity SEC filings, cap-table audits, or background checks."
homepage: https://api.unitcostlab.com/recipes/startup-breakout-vc-diligence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/startup-breakout-vc-diligence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/startup-breakout-vc-diligence.json
---

# Early-Stage Startup Breakout & VC Diligence Pack

Use when screening early-stage startups for VC diligence to fuse breakout growth signals, YC/Wellfound and traffic. Requires domain and company_name (optional yc_slug, wellfound_slug). Joins startup breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score. $0.75/call ($0 on errors). Not for public-equity SEC filings, cap-table audits, or background checks.

- **Audience**: VC associates, angel syndicates, corp-dev M&A scouts, and enterprise buyers
- **Domain**: Venture Capital & Private Startup Diligence
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/startup-breakout-vc-diligence
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/startup-breakout-vc-diligence.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-startup-breakout-vc-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/startup-breakout-vc-diligence",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_startup_breakout_diligence`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/startup-breakout-vc-diligence`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/startup-breakout-vc-diligence" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"supabase.com","company_name":"Supabase","yc_slug":"supabase"}'
```

### Example Input JSON

```json
{
  "domain": "supabase.com",
  "company_name": "Supabase",
  "yc_slug": "supabase"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
