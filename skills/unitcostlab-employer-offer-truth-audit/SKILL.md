---
name: unitcostlab-employer-offer-truth-audit
description: "Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit — Use before accepting or negotiating a tech job offer to audit Levels.fyi comp bands, H-1B wages and morale. Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). Fuses Levels.fyi bands, H-1B LCA wages, Indeed morale and LinkedIn hiring into an offer verdict and counter-offer. $0.45/call ($0 on errors). Not for background checks, payroll tax, or employment law."
homepage: https://api.unitcostlab.com/recipes/employer-offer-truth-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/employer-offer-truth-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/employer-offer-truth-audit.json
---

# Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit

Use before accepting or negotiating a tech job offer to audit Levels.fyi comp bands, H-1B wages and morale. Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). Fuses Levels.fyi bands, H-1B LCA wages, Indeed morale and LinkedIn hiring into an offer verdict and counter-offer. $0.45/call ($0 on errors). Not for background checks, payroll tax, or employment law.

- **Audience**: Software engineers, executive candidates, recruiting teams, and comp committees
- **Domain**: Compensation Benchmarking & Career Due Diligence
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/employer-offer-truth-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/employer-offer-truth-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-employer-offer-truth-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/employer-offer-truth-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_employer_offer_truth`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/employer-offer-truth-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/employer-offer-truth-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_slug":"databricks","company_name":"Databricks","job_family_slug":"software-engineer","offer_total_comp_usd":265000,"offer_base_usd":185000}'
```

### Example Input JSON

```json
{
  "company_slug": "databricks",
  "company_name": "Databricks",
  "job_family_slug": "software-engineer",
  "offer_total_comp_usd": 265000,
  "offer_base_usd": 185000
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
