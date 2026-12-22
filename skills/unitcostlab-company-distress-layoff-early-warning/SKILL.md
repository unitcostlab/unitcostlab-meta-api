---
name: unitcostlab-company-distress-layoff-early-warning
description: "Company Operational Distress, Restructuring & Layoff Early-Warning Radar — Use before signing an enterprise vendor contract or executive offer to test multi-channel layoff and distress signals under Holm-Bonferroni FWER. Requires company_name and domain (optional ticker, issuer_cik). Returns confirmed vs noise-rejected distress verdict, ATS/hiring/traffic/SEC 8-K 2.05 telemetry, and Holm p-values. $0.79/call ($0 on errors). Operational distress and layoff signals only; not credit rating or legal advice."
homepage: https://api.unitcostlab.com/recipes/company-distress-layoff-early-warning
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.79"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/company-distress-layoff-early-warning
  openapi_url: https://api.unitcostlab.com/openapi/recipes/company-distress-layoff-early-warning.json
---

# Company Operational Distress, Restructuring & Layoff Early-Warning Radar

Use before signing an enterprise vendor contract or executive offer to test multi-channel layoff and distress signals under Holm-Bonferroni FWER. Requires company_name and domain (optional ticker, issuer_cik). Returns confirmed vs noise-rejected distress verdict, ATS/hiring/traffic/SEC 8-K 2.05 telemetry, and Holm p-values. $0.79/call ($0 on errors). Operational distress and layoff signals only; not credit rating or legal advice.

- **Audience**: Enterprise buyers, job candidates, and credit/equity analysts vetting companies for silent layoffs or operational distress
- **Domain**: Enterprise Counterparty Credit, Hiring Freeze & Restructuring Risk
- **Pricing**: 79 credits (`$0.79` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–22s live ATS × LinkedIn × Apollo × Indeed × traffic × SEC 8-K Item 2.05
- **Live Tool Page**: https://api.unitcostlab.com/recipes/company-distress-layoff-early-warning
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/company-distress-layoff-early-warning.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-company-distress-layoff-early-warning": {
      "url": "https://api.unitcostlab.com/mcp/recipes/company-distress-layoff-early-warning",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_company_distress_layoff_risk`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/company-distress-layoff-early-warning`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/company-distress-layoff-early-warning" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_name":"Intel","domain":"intel.com","ticker":"INTC"}'
```

### Example Input JSON

```json
{
  "company_name": "Intel",
  "domain": "intel.com",
  "ticker": "INTC"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
