# UnitCostLab — US Federal/State Statute & Live Recall Compliance Brief (Remote MCP Server)

Use when verifying US federal or state Bluebook statute/CFR citations alongside live CPSC/FDA recalls and recent enforcement actions. Requires 1–4 Bluebook citations and product_or_topic (optional state, agency_focus). Fuses Vaquill statutory text resolution, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief. $0.55/call ($0 on errors). Not for formal legal representation, non-US statutory codes, or patent prior-art searches.

Vaquill US statutes × Exa regulatory search × CPSC/openFDA recalls — $0.55/call ($0 on err).

- **MCP Tool Name**: `audit_us_statute_compliance_brief`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-statute-industry-compliance-brief`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-statute-industry-compliance-brief.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-statute-industry-compliance-brief`
- **Category**: Compliance, Identity & Public Alerts (`US Legal, Regulatory & Product Safety Compliance`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-statute-industry-compliance-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `citations` *(required)* — 1 to 4 US federal or state Bluebook statutory/CFR citations to resolve via Vaquill (e.g. ["16 C.F.R. 1213", "15 U.S.C. 2063"]).
- `product_or_topic` *(required)* — Regulated product category or compliance topic for Exa enforcement search and live CPSC/FDA recall lookup (e.g. "lithium battery infant monitor").
- `state` — Optional lowercase two-letter US state jurisdiction (e.g. "ca", "ny") when resolving state-specific statutory citations.
- `agency_focus` — Regulatory recall feed focus: "auto" (checks CPSC + FDA), "cpsc" (consumer goods), "fda" (food/drug/device), or "ftc".

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-statute-industry-compliance-brief \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"citations":["16 C.F.R. 1213","15 U.S.C. 2063"],"product_or_topic":"bunk bed guardrail consumer safety","agency_focus":"cpsc"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-statute-industry-compliance-brief
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-statute-industry-compliance-brief.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-statute-industry-compliance-brief
