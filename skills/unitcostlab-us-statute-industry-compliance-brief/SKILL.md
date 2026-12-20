---
name: unitcostlab-us-statute-industry-compliance-brief
description: "US Federal/State Statute & Live Recall Compliance Brief — Use when verifying US statute/CFR citations alongside live CPSC/FDA recalls and enforcement alerts. Requires product_or_topic (citations auto-inferred if omitted; optional citations, state, agency_focus). Fuses US statutory text, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief. $0.55/call ($0 on errors). Not for formal legal representation, non-US statutory codes, or patent prior-art searches."
homepage: https://api.unitcostlab.com/recipes/us-statute-industry-compliance-brief
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-statute-industry-compliance-brief.json
---

# US Federal/State Statute & Live Recall Compliance Brief

Use when verifying US statute/CFR citations alongside live CPSC/FDA recalls and enforcement alerts. Requires product_or_topic (citations auto-inferred if omitted; optional citations, state, agency_focus). Fuses US statutory text, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief. $0.55/call ($0 on errors). Not for formal legal representation, non-US statutory codes, or patent prior-art searches.

- **Audience**: Compliance counsel, regulatory ops teams, and US consumer/healthcare importers
- **Domain**: US Legal, Regulatory & Product Safety Compliance
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live US Statutes × Exa × CPSC/openFDA compliance brief
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-statute-industry-compliance-brief
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-statute-industry-compliance-brief.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-statute-industry-compliance-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_us_statute_compliance_brief`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-statute-industry-compliance-brief`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-statute-industry-compliance-brief" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"citations":["16 C.F.R. 1213","15 U.S.C. 2063"],"product_or_topic":"bunk bed guardrail consumer safety","agency_focus":"cpsc"}'
```

### Example Input JSON

```json
{
  "citations": [
    "16 C.F.R. 1213",
    "15 U.S.C. 2063"
  ],
  "product_or_topic": "bunk bed guardrail consumer safety",
  "agency_focus": "cpsc"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
