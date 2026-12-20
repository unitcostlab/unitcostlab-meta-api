# UnitCostLab — SaaS Renewal Leverage and Churn Risk Signals (Remote MCP Server)

Use before a SaaS subscription renewal to assess churn risk, customer sentiment, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 sentiment, Similarweb traffic, LinkedIn hiring, Reddit and vendor status for renewal talking points. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

Check G2, vendor pricing, traffic and service signals before SaaS renewal ($0.25/call).

- **MCP Tool Name**: `saas_renewal_churn_intel`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/saas-renewal-churn-intel`
- **Category**: Software, Mobile & Research (`SaaS procurement`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-saas-renewal-churn-intel": {
      "url": "https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Public SaaS vendor domain only, e.g. slack.com. Used for pricing, traffic and vendor identity checks.
- `g2_slug` — Optional G2 product slug if it differs from the domain brand. The vendor must still match.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"slack.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/saas-renewal-churn-intel
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/saas-renewal-churn-intel.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-saas-renewal-churn-intel
