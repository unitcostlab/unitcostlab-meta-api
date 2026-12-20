---
name: unitcostlab-local-storefront-reputation
description: "Local Storefront Reputation, Hours & Review Inflection — Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id (or store_name + city) and optionally yelp_place_id or official_url + business_name + target_date. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting."
homepage: https://api.unitcostlab.com/recipes/local-storefront-reputation
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation
  openapi_url: https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json
---

# Local Storefront Reputation, Hours & Review Inflection

Use when a local store gets more bad Google Maps or Yelp reviews or customers report unexpected closures. Supply Google Maps place_id (or store_name + city) and optionally yelp_place_id or official_url + business_name + target_date. Returns low-star shifts, complaint counts, owner reply rates and optional holiday risks. $0.15/call ($0 on errors). Samples only. No guaranteed opening times or review posting.

- **Audience**: Branch managers, local search teams and visit planners
- **Domain**: Local business operations
- **Pricing**: 15 credits (`$0.15` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 10–18s live
- **Live Tool Page**: https://api.unitcostlab.com/recipes/local-storefront-reputation
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/local-storefront-reputation.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-local-storefront-reputation": {
      "url": "https://api.unitcostlab.com/mcp/recipes/local-storefront-reputation",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `local_storefront_reputation`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/local-storefront-reputation`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/local-storefront-reputation" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"place_id":"ChIJaXQRs6lZwokRY6EFpJnhNNE","business_name":"Empire State Building","official_url":"https://www.esbnyc.com/visit","target_date":"2027-01-01","country_code":"US"}'
```

### Example Input JSON

```json
{
  "place_id": "ChIJaXQRs6lZwokRY6EFpJnhNNE",
  "business_name": "Empire State Building",
  "official_url": "https://www.esbnyc.com/visit",
  "target_date": "2027-01-01",
  "country_code": "US"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
