# UnitCostLab — Domain Acquisition, SEO Penalty & PBN Risk Audit (Remote MCP Server)

Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps. Requires target domain (optional asking_price_usd and include_anchors). Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict. $0.50/call ($0 on errors). Not for brand AI search citation audits or company KYB checks.

Ahrefs DR/anchors × Wayback × Google indexation domain acquisition audit — $0.50/call ($0 on err).

- **MCP Tool Name**: `audit_domain_acquisition_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/domain-acquisition-risk-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/domain-acquisition-risk-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/domain-acquisition-risk-audit`
- **Category**: Compliance, Identity & Public Alerts (`Domain Investing, SEO Due Diligence & M&A`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-domain-acquisition-risk-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Target domain being evaluated for acquisition, expired-domain auction or brand transfer (e.g. "cloudflare.com").
- `asking_price_usd` — Optional seller asking price or auction bid in USD to benchmark price per referring domain and authority.
- `include_anchors` — Set true to inspect top-5 Ahrefs backlink anchor texts (hard-capped at limit=5) for PBN/casino/pharma spam.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/domain-acquisition-risk-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"cloudflare.com","asking_price_usd":15000,"include_anchors":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/domain-acquisition-risk-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/domain-acquisition-risk-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-domain-acquisition-risk-audit
