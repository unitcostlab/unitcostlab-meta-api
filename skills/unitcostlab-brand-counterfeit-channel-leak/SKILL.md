---
name: unitcostlab-brand-counterfeit-channel-leak
description: "Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit — Use when auditing a brand SKU for MAP violations, unauthorized sellers, gray-market cuts and 1688 leaks. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available. $0.50/call ($0 on errors). For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings."
homepage: https://api.unitcostlab.com/recipes/brand-counterfeit-channel-leak
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak
  openapi_url: https://api.unitcostlab.com/openapi/recipes/brand-counterfeit-channel-leak.json
---

# Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit

Use when auditing a brand SKU for MAP violations, unauthorized sellers, gray-market cuts and 1688 leaks. Requires brand_name, product_query and map_price_usd (optional asin, cn_wholesale_query). Reports SKU-matched undercuts across Amazon, Walmart, eBay and Google Shopping with seller evidence where available. $0.50/call ($0 on errors). For brand owners enforcing MAP policies only; not for USITC patent searches or trademark filings.

- **Audience**: DTC brand operators, MAP enforcement leads, and IP counsel
- **Domain**: Brand Protection & Channel Compliance
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–22s 6-channel MAP & wholesale leak scan
- **Live Tool Page**: https://api.unitcostlab.com/recipes/brand-counterfeit-channel-leak
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/brand-counterfeit-channel-leak.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-brand-counterfeit-channel-leak": {
      "url": "https://api.unitcostlab.com/mcp/recipes/brand-counterfeit-channel-leak",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `detect_brand_channel_price_leak`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/brand-counterfeit-channel-leak`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/brand-counterfeit-channel-leak" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"brand_name":"Stanley","product_query":"Stanley Quencher H2.0 40oz","map_price_usd":45,"cn_wholesale_query":"史丹利 保温杯 40oz"}'
```

### Example Input JSON

```json
{
  "brand_name": "Stanley",
  "product_query": "Stanley Quencher H2.0 40oz",
  "map_price_usd": 45,
  "cn_wholesale_query": "史丹利 保温杯 40oz"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
