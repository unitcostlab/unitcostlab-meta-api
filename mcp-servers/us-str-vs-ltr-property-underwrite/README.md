# UnitCostLab — US Property STR vs LTR Cash-Flow Underwriting (Remote MCP Server)

Use when underwriting a US property purchase for Airbnb short-term rental versus long-term lease cash flow. Requires Zillow zpid (or Zillow listing URL) and location (city/state or ZIP). Fuses Zillow price, Zestimate, rent index, mortgage rates, Airbnb comps and Booking hotels into PITI, cash-on-cash yield and break-even occupancy. $0.75/call ($0 on errors). Not for non-US properties, HOA bylaws legal review, or generic mortgage theory.

Zillow × Airbnb × Booking cash-flow & break-even occupancy underwriting — $0.75/call ($0 on errors).

- **MCP Tool Name**: `underwrite_us_str_vs_ltr_property`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-str-vs-ltr-property-underwrite`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-str-vs-ltr-property-underwrite`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-str-vs-ltr-property-underwrite.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-str-vs-ltr-property-underwrite`
- **Category**: Market, Pricing & Business Identity (`US Real Estate & Short-Term Rental Investment`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-str-vs-ltr-property-underwrite": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-str-vs-ltr-property-underwrite",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `zpid` *(required)* — Numeric Zillow property ID (zpid) or Zillow listing URL (e.g. "29505949" or "https://www.zillow.com/homedetails/.../29505949_zpid/").
- `location` *(required)* — Neighborhood, city/state, or ZIP code (e.g. "Austin, TX") for area rent trends, Airbnb comps and hotel anchor.
- `down_payment_pct` — Down payment percentage (0-100, default 20) used to compute 30-year mortgage principal and cash-on-cash yield.
- `bedrooms` — Optional minimum bedroom filter for Airbnb comparable stays; defaults to the Zillow property bedroom count.
- `check_in_date` — Optional YYYY-MM-DD check-in date for Airbnb/Booking nightly rate sampling (defaults to 30 days ahead).
- `check_out_date` — Optional YYYY-MM-DD check-out date after check_in_date (defaults to 3 nights after check-in).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-str-vs-ltr-property-underwrite \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"zpid":"29505949","location":"Austin, TX","down_payment_pct":20,"bedrooms":3}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-str-vs-ltr-property-underwrite
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-str-vs-ltr-property-underwrite.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-str-vs-ltr-property-underwrite
