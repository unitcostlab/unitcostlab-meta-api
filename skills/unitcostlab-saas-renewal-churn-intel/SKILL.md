---
name: unitcostlab-saas-renewal-churn-intel
description: "SaaS Renewal Leverage and Churn Risk Signals — Use before a SaaS subscription renewal to assess churn risk, customer sentiment, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 sentiment, Similarweb traffic, LinkedIn hiring, Reddit and vendor status for renewal talking points. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance."
homepage: https://api.unitcostlab.com/recipes/saas-renewal-churn-intel
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel
  openapi_url: https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json
---

# SaaS Renewal Leverage and Churn Risk Signals

Use before a SaaS subscription renewal to assess churn risk, customer sentiment, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 sentiment, Similarweb traffic, LinkedIn hiring, Reddit and vendor status for renewal talking points. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

- **Audience**: Software buyers, FinOps and vendor management teams
- **Domain**: SaaS procurement
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–16s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/saas-renewal-churn-intel
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-saas-renewal-churn-intel": {
      "url": "https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `saas_renewal_churn_intel`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/saas-renewal-churn-intel`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"slack.com"}'
```

### Example Input JSON

```json
{
  "domain": "slack.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
