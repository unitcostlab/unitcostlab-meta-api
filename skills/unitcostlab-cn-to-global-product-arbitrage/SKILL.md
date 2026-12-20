---
name: unitcostlab-cn-to-global-product-arbitrage
description: "China Viral Trend to Global Retail Arbitrage Radar — Use when scouting viral China products (小红书/抖音/1688跨境选品) for overseas supply gaps and retail-to-factory multiples. Requires cn_keyword (Chinese term) and en_keyword (English term). Fuses Xiaohongshu, Douyin, 1688 factory quotes and Amazon/Walmart overseas medians into a price multiple. $0.50/call ($0 on errors). Not for single-listing landed-cost audits or domestic spread checks."
homepage: https://api.unitcostlab.com/recipes/cn-to-global-product-arbitrage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/cn-to-global-product-arbitrage
  openapi_url: https://api.unitcostlab.com/openapi/recipes/cn-to-global-product-arbitrage.json
---

# China Viral Trend to Global Retail Arbitrage Radar

Use when scouting viral China products (小红书/抖音/1688跨境选品) for overseas supply gaps and retail-to-factory multiples. Requires cn_keyword (Chinese term) and en_keyword (English term). Fuses Xiaohongshu, Douyin, 1688 factory quotes and Amazon/Walmart overseas medians into a price multiple. $0.50/call ($0 on errors). Not for single-listing landed-cost audits or domestic spread checks.

- **Audience**: Cross-border sellers, sourcing directors, TikTok Shop brands, and product-scout agents
- **Domain**: Cross-Border Product Discovery & Supply Arbitrage
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 8–25s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/cn-to-global-product-arbitrage
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/cn-to-global-product-arbitrage.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-cn-to-global-product-arbitrage": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cn-to-global-product-arbitrage",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `scan_cn_to_global_product_arbitrage`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cn-to-global-product-arbitrage`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/cn-to-global-product-arbitrage" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"cn_keyword":"磁吸手机支架","en_keyword":"magnetic phone stand desk","fx_cny_per_usd":7.2,"amazon_domain":"amazon.com"}'
```

### Example Input JSON

```json
{
  "cn_keyword": "磁吸手机支架",
  "en_keyword": "magnetic phone stand desk",
  "fx_cny_per_usd": 7.2,
  "amazon_domain": "amazon.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
