# UnitCostLab — Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit (Remote MCP Server)

Use before accepting or negotiating a tech job offer to audit Levels.fyi comp bands, H-1B wages and morale. Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). Fuses Levels.fyi bands, H-1B LCA wages, Indeed morale and LinkedIn hiring into an offer verdict and counter-offer. $0.45/call ($0 on errors). Not for background checks, payroll tax, or employment law.

Levels.fyi × H-1B LCA × Indeed/Glassdoor offer & morale audit — $0.45/call ($0 on err).

- **MCP Tool Name**: `audit_employer_offer_truth`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/employer-offer-truth-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/employer-offer-truth-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/employer-offer-truth-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/employer-offer-truth-audit`
- **Category**: Compliance, Identity & Public Alerts (`Compensation Benchmarking & Career Due Diligence`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-employer-offer-truth-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/employer-offer-truth-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_slug` *(required)* — Levels.fyi company slug in lowercase (e.g. "databricks", "google", "airbnb").
- `company_name` *(required)* — Employer display name for Indeed reviews, H-1B matching, and LinkedIn hiring checks (e.g. "Databricks").
- `job_family_slug` — Levels.fyi job family slug (e.g. "software-engineer", "product-manager", "data-scientist").
- `location_slug` — Optional Levels.fyi location slug (e.g. "san-francisco-bay-area", "greater-seattle-area").
- `offer_total_comp_usd` — Optional quoted annual total compensation in USD to benchmark against Levels.fyi median/percentiles.
- `offer_base_usd` — Optional quoted annual base salary in USD to compare against same-role Levels.fyi base pay and matched H-1B wages.
- `glassdoor_url` — Optional full Glassdoor company Overview/Reviews URL (containing numeric E/IE ID) for employer profile enrichment.
- `h1b_year` — H-1B LCA filing year to query on Levels.fyi (2020–2025).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/employer-offer-truth-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_slug":"databricks","company_name":"Databricks","job_family_slug":"software-engineer","offer_total_comp_usd":265000,"offer_base_usd":185000}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/employer-offer-truth-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/employer-offer-truth-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-employer-offer-truth-audit
