# UnitCostLab — SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit) (Remote MCP Server)

Use when building a SaaS competitor switching matrix comparing G2 alternatives, Capterra cons and Reddit migration discussions. Requires product_name (optional g2_slug, capterra_product_id, capterra_slug). Fuses live G2 alternatives, Capterra buyer reviews and Reddit migration chatter into top challengers and churn drivers. $0.55/call ($0 on errors). Not for single-vendor SaaS renewal leverage checks or B2B agency Clutch audits.

G2 catalog & alternatives × Capterra reviews × Reddit switching threads matrix — $0.55/call.

- **MCP Tool Name**: `build_saas_switching_matrix`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/saas-category-switching-matrix`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/saas-category-switching-matrix`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/saas-category-switching-matrix.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/saas-category-switching-matrix`
- **Category**: Market, Pricing & Business Identity (`SaaS Competitive & Buyer Intelligence`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-saas-category-switching-matrix": {
      "url": "https://api.unitcostlab.com/mcp/recipes/saas-category-switching-matrix",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `product_name` *(required)* — Incumbent SaaS product name to audit switching alternatives and churn drivers (e.g. "HubSpot CRM" or "Monday.com").
- `g2_slug` — Optional exact G2 product slug (e.g. "hubspot-sales-hub") to skip catalog lookup.
- `capterra_product_id` — Optional numeric Capterra product ID to pull verified buyer reviews directly.
- `capterra_slug` — Optional Capterra URL slug matching capterra_product_id (e.g. "HubSpot-CRM").
- `data_portability_blocked` — Optional flag indicating critical incumbent data cannot be exported/migrated; withdraws switching recommendation when true.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/saas-category-switching-matrix \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_name":"HubSpot CRM","g2_slug":"hubspot-crm"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/saas-category-switching-matrix
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/saas-category-switching-matrix.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-saas-category-switching-matrix
