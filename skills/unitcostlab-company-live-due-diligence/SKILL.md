---
name: unitcostlab-company-live-due-diligence
description: "Company & Supplier Live Multi-Source Due Diligence Dossier — Use when vetting a B2B supplier, vendor or counterparty for KYB before wiring a deposit: LinkedIn headcount/hiring, web traffic, domain age, DNS SPF/DMARC, customs and OFAC/UFLPA sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses LinkedIn, Similarweb, Tendata customs, RDAP & OFAC/UFLPA into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Not wire approval; $0 HTTP 503 if feeds fail."
homepage: https://api.unitcostlab.com/recipes/company-live-due-diligence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json
---

# Company & Supplier Live Multi-Source Due Diligence Dossier

Use when vetting a B2B supplier, vendor or counterparty for KYB before wiring a deposit: LinkedIn headcount/hiring, web traffic, domain age, DNS SPF/DMARC, customs and OFAC/UFLPA sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses LinkedIn, Similarweb, Tendata customs, RDAP & OFAC/UFLPA into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Not wire approval; $0 HTTP 503 if feeds fail.

- **Audience**: Procurement agents, AP fraud teams, B2B marketplaces & KYB workflows
- **Domain**: B2B Counterparty & Supplier Verification
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 2–6s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/company-live-due-diligence
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-company-live-due-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_company_live_due_diligence`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/company-live-due-diligence`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/company-live-due-diligence" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"cloudflare.com","company_name":"Cloudflare","country":"US","include_trade_signals":true}'
```

### Example Input JSON

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "country": "US",
  "include_trade_signals": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
