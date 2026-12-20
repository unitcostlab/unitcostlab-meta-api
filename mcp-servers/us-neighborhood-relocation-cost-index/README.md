# UnitCostLab — US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit (Remote MCP Server)

Use before moving to a US city or negotiating relocation to audit Zillow values, Homes.com rents, gas and AQI. Requires city_state and state_code (optional household_income_usd, property_type). Fuses Zillow values, Homes.com rents, Census income, AAA gas and IQAir into rent-burden % and a 0-100 score. $0.50/call ($0 on errors). Not for Airbnb investment underwriting, commercial leases, or non-US moves.

Zillow × Homes.com × Census × AAA Gas × IQAir US relocation cost index — $0.50/call ($0 on errors).

- **MCP Tool Name**: `score_us_neighborhood_relocation_cost`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-neighborhood-relocation-cost-index`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-neighborhood-relocation-cost-index`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-neighborhood-relocation-cost-index.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-neighborhood-relocation-cost-index`
- **Category**: Market, Pricing & Business Identity (`Consumer Relocation & Household Affordability`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-neighborhood-relocation-cost-index": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-neighborhood-relocation-cost-index",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `city_state` *(required)* — Target US city and state for relocation underwriting (e.g. "Raleigh, NC", "Denver, CO").
- `state_code` *(required)* — Two-letter US state postal code for AAA metro fuel prices (e.g. "NC", "CO").
- `household_income_usd` — Optional gross annual household income in USD to compute your true rent-burden % and buy-vs-rent multiple.
- `property_type` — Optional Homes.com rental property filter ("houses", "townhouses", or "condos").
- `iqair_state_slug` — Optional IQAir state slug (e.g. "north-carolina") to include live air-quality scoring.
- `iqair_city_slug` — Optional IQAir city slug (e.g. "raleigh") paired with iqair_state_slug.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-neighborhood-relocation-cost-index \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"city_state":"Raleigh, NC","state_code":"NC","household_income_usd":135000,"property_type":"houses"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-neighborhood-relocation-cost-index
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-neighborhood-relocation-cost-index.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-neighborhood-relocation-cost-index
