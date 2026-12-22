---
name: unitcostlab-consumer-hype-resale-falsifier
description: "Consumer Product Viral Hype vs Completed Resale Reality Falsifier — Use when testing whether viral consumer hardware buzz is durable demand or a resale-collapse bubble across US or CN markets. Requires product_keyword (optional market US/CN, retail_msrp_usd). Returns noise-filtered resale retention, condition-stratified Simpson check, hype d-prime/bias, and Manski bounds. $0.50/call ($0 on errors). Consumer resale and hype-falsification only; not grading or authentication."
homepage: https://api.unitcostlab.com/recipes/consumer-hype-resale-falsifier
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/consumer-hype-resale-falsifier
  openapi_url: https://api.unitcostlab.com/openapi/recipes/consumer-hype-resale-falsifier.json
---

# Consumer Product Viral Hype vs Completed Resale Reality Falsifier

Use when testing whether viral consumer hardware buzz is durable demand or a resale-collapse bubble across US or CN markets. Requires product_keyword (optional market US/CN, retail_msrp_usd). Returns noise-filtered resale retention, condition-stratified Simpson check, hype d-prime/bias, and Manski bounds. $0.50/call ($0 on errors). Consumer resale and hype-falsification only; not grading or authentication.

- **Audience**: Consumer investors, DTC product scouts, and resellers falsifying viral product hype against real completed secondary-market prices
- **Domain**: Consumer Hardware Demand Verification & Resale Value Intelligence
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–24s live retail anchor × completed resale × social buzz & trends
- **Live Tool Page**: https://api.unitcostlab.com/recipes/consumer-hype-resale-falsifier
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/consumer-hype-resale-falsifier.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-consumer-hype-resale-falsifier": {
      "url": "https://api.unitcostlab.com/mcp/recipes/consumer-hype-resale-falsifier",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `falsify_consumer_hype_vs_resale`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/consumer-hype-resale-falsifier`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/consumer-hype-resale-falsifier" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"product_keyword":"Sony WH-1000XM5","market":"US","retail_msrp_usd":399}'
```

### Example Input JSON

```json
{
  "product_keyword": "Sony WH-1000XM5",
  "market": "US",
  "retail_msrp_usd": 399
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
