---
name: unitcostlab-agency-vendor-credibility-audit
description: "B2B Agency & Outsourcing Vendor Credibility Audit — Use before signing a dev-shop or marketing agency retainer to cross-check Clutch vs Trustpilot and domain age. Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). Fuses Clutch reviews, Trustpilot summary, Ahrefs DR and RDAP age into divergence flags and a vendor verdict. $0.50/call ($0 on errors). Not for SaaS renewals, factory audits, or contract law."
homepage: https://api.unitcostlab.com/recipes/agency-vendor-credibility-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/agency-vendor-credibility-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/agency-vendor-credibility-audit.json
---

# B2B Agency & Outsourcing Vendor Credibility Audit

Use before signing a dev-shop or marketing agency retainer to cross-check Clutch vs Trustpilot and domain age. Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). Fuses Clutch reviews, Trustpilot summary, Ahrefs DR and RDAP age into divergence flags and a vendor verdict. $0.50/call ($0 on errors). Not for SaaS renewals, factory audits, or contract law.

- **Audience**: VP Engineering, procurement leads, startup founders, and marketing buyers
- **Domain**: B2B Vendor Procurement & Outsourcing Diligence
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–12s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/agency-vendor-credibility-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/agency-vendor-credibility-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-agency-vendor-credibility-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/agency-vendor-credibility-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_b2b_agency_credibility`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/agency-vendor-credibility-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/agency-vendor-credibility-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"clutch_slug":"simform","domain":"simform.com","quoted_hourly_rate_usd":85}'
```

### Example Input JSON

```json
{
  "clutch_slug": "simform",
  "domain": "simform.com",
  "quoted_hourly_rate_usd": 85
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
