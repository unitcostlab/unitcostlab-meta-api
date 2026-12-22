---
name: unitcostlab-us-home-buyer-nash-offer-underwriter
description: "US Home Buyer Closed-Comps Nash Bargaining Offer & Tolerance-Stack Underwriter — Use before submitting a US home offer to anchor fair value on closed sales, solve a Nash offer ladder, and stress-test PITI solvency. Requires location and asking_price_usd (optional sqft, beds, days_on_market). Returns closed-comps fair value, opening/Nash/walk-away ladder (or NO_ZOPA walk-away), and stressed monthly PITI. $0.75/call ($0 on errors). US buyer offer underwriting only; not an appraisal, mortgage quote, or legal advice."
homepage: https://api.unitcostlab.com/recipes/us-home-buyer-nash-offer-underwriter
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-home-buyer-nash-offer-underwriter
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-home-buyer-nash-offer-underwriter.json
---

# US Home Buyer Closed-Comps Nash Bargaining Offer & Tolerance-Stack Underwriter

Use before submitting a US home offer to anchor fair value on closed sales, solve a Nash offer ladder, and stress-test PITI solvency. Requires location and asking_price_usd (optional sqft, beds, days_on_market). Returns closed-comps fair value, opening/Nash/walk-away ladder (or NO_ZOPA walk-away), and stressed monthly PITI. $0.75/call ($0 on errors). US buyer offer underwriting only; not an appraisal, mortgage quote, or legal advice.

- **Audience**: US home buyers, buyer agents, and residential investors structuring disciplined offer ladders anchored on closed sales
- **Domain**: Residential Real Estate Negotiation & Carrying-Cost Solvency
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–26s live closed sales × active MLS inventory × FRED 30Y mortgage × state tax
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-home-buyer-nash-offer-underwriter
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-home-buyer-nash-offer-underwriter.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-home-buyer-nash-offer-underwriter": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-home-buyer-nash-offer-underwriter",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `underwrite_us_home_nash_offer`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-home-buyer-nash-offer-underwriter`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-home-buyer-nash-offer-underwriter" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"location":"Denver, CO 80202","asking_price_usd":585000,"sqft":2100,"beds":3,"days_on_market":48,"price_cuts_count":1,"down_payment_pct":20}'
```

### Example Input JSON

```json
{
  "location": "Denver, CO 80202",
  "asking_price_usd": 585000,
  "sqft": 2100,
  "beds": 3,
  "days_on_market": 48,
  "price_cuts_count": 1,
  "down_payment_pct": 20
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
