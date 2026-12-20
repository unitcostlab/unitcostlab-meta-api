---
name: unitcostlab-retail-channel-arbitrage
description: "US Retail Channel Arbitrage & Sourcing Benchmark — Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping. Supply one UPC/GTIN, exact model number, or Amazon product URL. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer."
homepage: https://api.unitcostlab.com/recipes/retail-channel-arbitrage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage
  openapi_url: https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json
---

# US Retail Channel Arbitrage & Sourcing Benchmark

Use when comparing US store retail arbitrage and resell headroom across Amazon, Walmart and Google Shopping. Supply one UPC/GTIN, exact model number, or Amazon product URL. Returns matched USD unit asks, price spread, landed budget and conditional USITC FOB ceiling vs 1688. $0.20/call ($0 on errors). No guaranteed profit. Requires Amazon plus one independent retailer.

- **Audience**: Retail buyers, marketplace resellers and sourcing teams
- **Domain**: US retail price comparison
- **Pricing**: 20 credits (`$0.20` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: Two Amazon requests plus parallel US retail searches, optional 1688 quote
- **Live Tool Page**: https://api.unitcostlab.com/recipes/retail-channel-arbitrage
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/retail-channel-arbitrage.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-retail-channel-arbitrage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/retail-channel-arbitrage",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `retail_channel_arbitrage`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/retail-channel-arbitrage`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/retail-channel-arbitrage" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"upc_or_model":"fx-991CW"}'
```

### Example Input JSON

```json
{
  "upc_or_model": "fx-991CW"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
