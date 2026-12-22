# UnitCostLab — Residential Property Hidden Insurance-Surge, Property-Tax Reset & HOA Cliff Audit (Remote MCP Server)

Use before buying a US condo or flip to catch post-close property tax resets, insurance spikes, and HOA special-assessment sell-offs. Requires property_address (optional purchase_price_usd and total_building_units). Returns post-close tax reset, stressed monthly carrying stack, building sell-off ratio, and HOA cliff veto. $0.45/call ($0 on errors). Hidden carrying-cost, HOA assessment & insurance shock audit; not title search.

MLS building inventory × property tax reset × special-assessment stampede veto — $0.45/call.

- **MCP Tool Name**: `audit_residential_acquisition_insurance_and_hoa_cliff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap`
- **Category**: Market, Pricing & Business Identity (`US Residential & Condo Acquisition Hidden Carrying-Cost & Special Assessment Risk`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-residential-flip-hidden-hoa-special-assessment-insurance-trap": {
      "url": "https://api.unitcostlab.com/mcp/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `property_address` *(required)* — Full US street address including city, state, and ZIP (e.g. "888 Brickell Key Dr, Miami, FL 33131").
- `purchase_price_usd` — Optional target purchase price in USD for post-closing property tax reset modeling.
- `estimated_monthly_rent_usd` — Optional expected gross monthly rent in USD to compute carrying-cost burden.
- `total_building_units` — Optional total units in the condo/HOA building to detect owner sell-off stampede (>12% listed).
- `year_built` — Optional construction year (pre-1995 coastal condos face mandatory milestone/SIRS reserve assessments).
- `current_monthly_hoa_usd` — Optional seller-disclosed monthly HOA fee in USD.
- `current_annual_insurance_usd` — Optional seller-disclosed annual property insurance premium in USD.
- `zpid` — Optional Zillow Property ID (zpid) for direct listing tax/HOA cross-check.
- `homes_listing_url` — Optional Homes.com property listing URL for detailed HOA/tax/building metadata.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"property_address":"888 Brickell Key Dr, Miami, FL 33131","purchase_price_usd":540000,"estimated_monthly_rent_usd":3400,"total_building_units":180,"year_built":1982,"current_monthly_hoa_usd":1150}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/residential-flip-hidden-hoa-special-assessment-insurance-trap.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-residential-flip-hidden-hoa-special-assessment-insurance-trap
