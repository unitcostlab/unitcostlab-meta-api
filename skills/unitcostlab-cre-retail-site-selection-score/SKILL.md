---
name: unitcostlab-cre-retail-site-selection-score
description: "Commercial Retail Site Selection & Demographic Underwriting — Use before signing a US commercial retail lease or buying a storefront to score Crexi comps and demographics. Requires city_state and state_code (optional annual_rent_usd, sqft). Fuses Crexi listings, Census income, Zillow wealth and IQAir into a 0-100 site score and breakeven target. $0.85/call ($0 on errors). Not for residential flips, zoning law, or non-US leases."
homepage: https://api.unitcostlab.com/recipes/cre-retail-site-selection-score
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/cre-retail-site-selection-score
  openapi_url: https://api.unitcostlab.com/openapi/recipes/cre-retail-site-selection-score.json
---

# Commercial Retail Site Selection & Demographic Underwriting

Use before signing a US commercial retail lease or buying a storefront to score Crexi comps and demographics. Requires city_state and state_code (optional annual_rent_usd, sqft). Fuses Crexi listings, Census income, Zillow wealth and IQAir into a 0-100 site score and breakeven target. $0.85/call ($0 on errors). Not for residential flips, zoning law, or non-US leases.

- **Audience**: Franchise operators, retail expansion teams, CRE brokers, and SBA lenders
- **Domain**: Commercial Real Estate & Retail Expansion
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/cre-retail-site-selection-score
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/cre-retail-site-selection-score.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-cre-retail-site-selection-score": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cre-retail-site-selection-score",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `score_cre_retail_site_selection`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cre-retail-site-selection-score`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/cre-retail-site-selection-score" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"city_state":"Austin, TX","state_code":"TX","retail_category":"specialty coffee","annual_rent_usd":96000,"sqft":1800}'
```

### Example Input JSON

```json
{
  "city_state": "Austin, TX",
  "state_code": "TX",
  "retail_category": "specialty coffee",
  "annual_rent_usd": 96000,
  "sqft": 1800
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
