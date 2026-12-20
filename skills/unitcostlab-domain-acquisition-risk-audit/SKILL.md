---
name: unitcostlab-domain-acquisition-risk-audit
description: "Domain Acquisition, SEO Penalty & PBN Risk Audit — Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps. Requires target domain (optional asking_price_usd and include_anchors). Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict. $0.50/call ($0 on errors). Not for brand AI search citation audits or company KYB checks."
homepage: https://api.unitcostlab.com/recipes/domain-acquisition-risk-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/domain-acquisition-risk-audit.json
---

# Domain Acquisition, SEO Penalty & PBN Risk Audit

Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps. Requires target domain (optional asking_price_usd and include_anchors). Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict. $0.50/call ($0 on errors). Not for brand AI search citation audits or company KYB checks.

- **Audience**: Domain investors, SEO agencies, niche-site acquirers, and brand M&A diligence agents
- **Domain**: Domain Investing, SEO Due Diligence & M&A
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/domain-acquisition-risk-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/domain-acquisition-risk-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-domain-acquisition-risk-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_domain_acquisition_risk`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/domain-acquisition-risk-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/domain-acquisition-risk-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"cloudflare.com","asking_price_usd":15000,"include_anchors":true}'
```

### Example Input JSON

```json
{
  "domain": "cloudflare.com",
  "asking_price_usd": 15000,
  "include_anchors": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
