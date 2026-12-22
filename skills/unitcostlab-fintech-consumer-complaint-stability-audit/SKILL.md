---
name: unitcostlab-fintech-consumer-complaint-stability-audit
description: "Fintech & Financial Institution CFPB Complaint Stability & Enforcement Audit — Use when vetting a US fintech, neobank, or lender for CFPB complaint surges, account-freeze defects, and federal enforcement exposure. Requires company_name (optional domain, app_store_id, google_play_id). Returns CFPB CUSUM surge, Hill defect concentration, enforcement hits, and Holm-Bonferroni risk verdict. $0.55/call ($0 on errors). Consumer finance complaint-stability diagnostics only; not legal counsel."
homepage: https://api.unitcostlab.com/recipes/fintech-consumer-complaint-stability-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/fintech-consumer-complaint-stability-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/fintech-consumer-complaint-stability-audit.json
---

# Fintech & Financial Institution CFPB Complaint Stability & Enforcement Audit

Use when vetting a US fintech, neobank, or lender for CFPB complaint surges, account-freeze defects, and federal enforcement exposure. Requires company_name (optional domain, app_store_id, google_play_id). Returns CFPB CUSUM surge, Hill defect concentration, enforcement hits, and Holm-Bonferroni risk verdict. $0.55/call ($0 on errors). Consumer finance complaint-stability diagnostics only; not legal counsel.

- **Audience**: BaaS bank partners, fintech investors, and enterprise compliance teams monitoring CFPB complaint surges and enforcement risk
- **Domain**: Consumer Finance Regulatory Risk, Product Reliability & BaaS Due Diligence
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–24s live CFPB Complaints API × federal enforcement index × Trustpilot × Reddit/App reviews
- **Live Tool Page**: https://api.unitcostlab.com/recipes/fintech-consumer-complaint-stability-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/fintech-consumer-complaint-stability-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-fintech-consumer-complaint-stability-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/fintech-consumer-complaint-stability-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_fintech_complaint_stability`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/fintech-consumer-complaint-stability-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/fintech-consumer-complaint-stability-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_name":"Chime","domain":"chime.com","include_federal_enforcement":true}'
```

### Example Input JSON

```json
{
  "company_name": "Chime",
  "domain": "chime.com",
  "include_federal_enforcement": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
