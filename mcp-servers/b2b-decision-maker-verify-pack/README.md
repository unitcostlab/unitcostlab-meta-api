# UnitCostLab — B2B Org Mail-Pattern, Activity & Funding Reachability Pack (Remote MCP Server)

Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding. Requires root domain (optional company_name, department, linkedin_profile_url). Checks Hunter.io contacts, Apollo and DNS. LinkedPulse or Fundable may supplement the result. $0.65/call ($0 on errors). Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions.

Hunter.io, Apollo and DNS reachability with optional activity or funding checks — $0.65/call.

- **MCP Tool Name**: `verify_b2b_org_reachability`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/b2b-decision-maker-verify-pack`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/b2b-decision-maker-verify-pack.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/b2b-decision-maker-verify-pack`
- **Category**: Trade, Tariffs & Sourcing (`B2B Sales Ops & Outbound Verification`)
- **Pricing**: $0.65 / call (65 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-b2b-decision-maker-verify-pack": {
      "url": "https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Target B2B company root domain (e.g. "cloudflare.com", "linear.app").
- `company_name` — Optional display name to improve Apollo and Fundable entity matching.
- `department` — Optional Hunter.io department filter for decision-maker contact discovery.
- `linkedin_profile_url` — Optional personal LinkedIn profile URL (https://www.linkedin.com/in/...) to verify recent posting activity via LinkedPulse.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/b2b-decision-maker-verify-pack \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"linear.app","company_name":"Linear","department":"executive"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/b2b-decision-maker-verify-pack
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/b2b-decision-maker-verify-pack.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-b2b-decision-maker-verify-pack
