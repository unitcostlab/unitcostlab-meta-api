# UnitCostLab — US Home Buyer Closed-Comps Nash Bargaining Offer & Tolerance-Stack Underwriter (Remote MCP Server)

Use before submitting a US home offer to anchor fair value on closed sales, solve a Nash offer ladder, and stress-test PITI solvency. Requires location and asking_price_usd (optional sqft, beds, days_on_market). Returns closed-comps fair value, opening/Nash/walk-away ladder (or NO_ZOPA walk-away), and stressed monthly PITI. $0.75/call ($0 on errors). US buyer offer underwriting only; not an appraisal, mortgage quote, or legal advice.

Closed sales comps × active inventory × FRED 30Y rate & Nash offer ladder — $0.75/call.

- **MCP Tool Name**: `underwrite_us_home_nash_offer`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-home-buyer-nash-offer-underwriter`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-home-buyer-nash-offer-underwriter`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-home-buyer-nash-offer-underwriter.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-home-buyer-nash-offer-underwriter`
- **Category**: Market, Pricing & Business Identity (`Residential Real Estate Negotiation & Carrying-Cost Solvency`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-home-buyer-nash-offer-underwriter": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-home-buyer-nash-offer-underwriter",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `location` *(required)* — US city, state or ZIP code of the target home (e.g. "Austin, TX", "Denver, CO 80202").
- `asking_price_usd` *(required)* — Current listing asking price in USD (e.g. 585000).
- `sqft` — Optional subject home living area in square feet for price-per-sqft comparable anchoring.
- `beds` — Optional subject bedroom count to filter comparable closed sales.
- `baths` — Optional subject bathroom count.
- `days_on_market` — Optional current listing days on market (DOM) to calibrate seller reservation pressure.
- `price_cuts_count` — Optional number of historical asking-price reductions on the subject listing.
- `hoa_monthly_usd` — Monthly HOA dues in USD (default 0).
- `down_payment_pct` — Buyer down-payment percentage of purchase price (default 20).
- `buyer_max_monthly_piti_usd` — Optional buyer hard monthly PITI+HOA budget ceiling in USD to enforce affordability walk-away cap.
- `zpid` — Optional exact Zillow ZPID for subject-property assessment and tax lookup.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-home-buyer-nash-offer-underwriter \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"location":"Denver, CO 80202","asking_price_usd":585000,"sqft":2100,"beds":3,"days_on_market":48,"price_cuts_count":1,"down_payment_pct":20}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-home-buyer-nash-offer-underwriter
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-home-buyer-nash-offer-underwriter.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-home-buyer-nash-offer-underwriter
