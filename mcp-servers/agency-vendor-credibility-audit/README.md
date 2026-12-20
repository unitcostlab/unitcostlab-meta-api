# UnitCostLab — B2B Agency & Outsourcing Vendor Credibility Audit (Remote MCP Server)

Use before signing a dev-shop or marketing agency retainer to cross-check Clutch vs Trustpilot and domain age. Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). Fuses Clutch reviews, Trustpilot summary, Ahrefs DR and RDAP age into divergence flags and a vendor verdict. $0.50/call ($0 on errors). Not for SaaS renewals, factory audits, or contract law.

Verify B2B agencies via Clutch vs Trustpilot, Ahrefs DR & RDAP domain age ($0.50/call).

- **MCP Tool Name**: `audit_b2b_agency_credibility`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/agency-vendor-credibility-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/agency-vendor-credibility-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/agency-vendor-credibility-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/agency-vendor-credibility-audit`
- **Category**: Trade, Tariffs & Sourcing (`B2B Vendor Procurement & Outsourcing Diligence`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-agency-vendor-credibility-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/agency-vendor-credibility-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `clutch_slug` *(required)* — Clutch agency profile slug (e.g. "simform", "bairesdev", "thoughtbot").
- `domain` *(required)* — Agency primary website domain for Trustpilot, Ahrefs DR and RDAP registration-age checks (e.g. "simform.com").
- `linkedin_url` — Optional LinkedIn company URL to cross-check claimed headcount vs verified staff count.
- `quoted_hourly_rate_usd` — Optional hourly rate quoted in the vendor proposal to test against Clutch published rate bands.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/agency-vendor-credibility-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"clutch_slug":"simform","domain":"simform.com","quoted_hourly_rate_usd":85}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/agency-vendor-credibility-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/agency-vendor-credibility-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-agency-vendor-credibility-audit
