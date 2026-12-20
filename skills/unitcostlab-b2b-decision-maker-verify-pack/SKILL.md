---
name: unitcostlab-b2b-decision-maker-verify-pack
description: "B2B Org Mail-Pattern, Activity & Funding Reachability Pack — Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding. Requires root domain (optional company_name, department, linkedin_profile_url). Checks Hunter.io contacts, Apollo and DNS. LinkedIn profile activity or Fundable may supplement the result. $0.65/call ($0 on errors). Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions."
homepage: https://api.unitcostlab.com/recipes/b2b-decision-maker-verify-pack
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.65"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack
  openapi_url: https://api.unitcostlab.com/openapi/recipes/b2b-decision-maker-verify-pack.json
---

# B2B Org Mail-Pattern, Activity & Funding Reachability Pack

Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding. Requires root domain (optional company_name, department, linkedin_profile_url). Checks Hunter.io contacts, Apollo and DNS. LinkedIn profile activity or Fundable may supplement the result. $0.65/call ($0 on errors). Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions.

- **Audience**: RevOps teams, enterprise SDRs, and B2B outbound automation agents
- **Domain**: B2B Sales Ops & Outbound Verification
- **Pricing**: 65 credits (`$0.65` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live Hunter × Apollo × LinkedIn Activity × Fundable × DNS
- **Live Tool Page**: https://api.unitcostlab.com/recipes/b2b-decision-maker-verify-pack
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/b2b-decision-maker-verify-pack.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-b2b-decision-maker-verify-pack": {
      "url": "https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `verify_b2b_org_reachability`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/b2b-decision-maker-verify-pack`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/b2b-decision-maker-verify-pack" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"domain":"linear.app","company_name":"Linear","department":"executive"}'
```

### Example Input JSON

```json
{
  "domain": "linear.app",
  "company_name": "Linear",
  "department": "executive"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
