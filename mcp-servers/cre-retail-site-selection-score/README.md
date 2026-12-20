# UnitCostLab — Commercial Retail Site Selection & Demographic Underwriting (Remote MCP Server)

Use before signing a US commercial retail lease or buying a storefront to score Crexi comps and demographics. Requires city_state and state_code (optional annual_rent_usd, sqft). Fuses Crexi listings, Census income, Zillow wealth and IQAir into a 0-100 site score and breakeven target. $0.85/call ($0 on errors). Not for residential flips, zoning law, or non-US leases.

Crexi × Census × Zillow commercial retail site score & lease breakeven — $0.85/call ($0 on err).

- **MCP Tool Name**: `score_cre_retail_site_selection`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/cre-retail-site-selection-score`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/cre-retail-site-selection-score`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/cre-retail-site-selection-score.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cre-retail-site-selection-score`
- **Category**: Market, Pricing & Business Identity (`Commercial Real Estate & Retail Expansion`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cre-retail-site-selection-score": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cre-retail-site-selection-score",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `city_state` *(required)* — Target US city and state for commercial retail site selection (e.g. "Austin, TX").
- `state_code` *(required)* — Two-letter US state postal code for Crexi commercial comparables (e.g. "TX").
- `retail_category` — Business concept or retail category for local competition checks (e.g. "specialty coffee", "pilates studio").
- `crexi_listing_url_or_id` — Optional Crexi numeric property ID or /properties/<ID> URL for direct commercial subject lookup.
- `annual_rent_usd` — Optional quoted annual NNN/base lease cost in USD to test rent-to-income & breakeven load.
- `sqft` — Optional retail space size in square feet to compute $/sqft rent vs local Crexi comps.
- `iqair_state_slug` — Optional IQAir state slug (e.g. "texas") for foot-traffic environmental quality check.
- `iqair_city_slug` — Optional IQAir city slug (e.g. "austin") paired with iqair_state_slug.
- `google_maps_place_id` — Optional Google Maps place ID or URL of a nearby anchor/competitor storefront to audit local review volume and average rating.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/cre-retail-site-selection-score \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"city_state":"Austin, TX","state_code":"TX","retail_category":"specialty coffee","annual_rent_usd":96000,"sqft":1800}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/cre-retail-site-selection-score
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/cre-retail-site-selection-score.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cre-retail-site-selection-score
