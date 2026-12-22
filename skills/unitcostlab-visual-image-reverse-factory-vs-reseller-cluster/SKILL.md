---
name: unitcostlab-visual-image-reverse-factory-vs-reseller-cluster
description: "Visual Reverse-Search Same-Photo Reseller Collapse & True Mold-Owner Finder — Use when sourcing a product from a photo to strip cloned 1688 trading resellers and isolate true industrial-belt origin factories. Requires product_image_url and product_keyword_cn. Returns cloned-reseller collapse stats, ranked factories vs stripped brokers, markup spread, and private-mold veto. $0.45/call ($0 on errors). Visual sourcing & factory separation only; no factory visits or purchase orders."
homepage: https://api.unitcostlab.com/recipes/visual-image-reverse-factory-vs-reseller-cluster
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster
  openapi_url: https://api.unitcostlab.com/openapi/recipes/visual-image-reverse-factory-vs-reseller-cluster.json
---

# Visual Reverse-Search Same-Photo Reseller Collapse & True Mold-Owner Finder

Use when sourcing a product from a photo to strip cloned 1688 trading resellers and isolate true industrial-belt origin factories. Requires product_image_url and product_keyword_cn. Returns cloned-reseller collapse stats, ranked factories vs stripped brokers, markup spread, and private-mold veto. $0.45/call ($0 on errors). Visual sourcing & factory separation only; no factory visits or purchase orders.

- **Audience**: Cross-border sellers, sourcing agents, and product buyers stripping cloned dropshipping traders from product photos to find true Chinese industrial-belt mold factories
- **Domain**: Visual Product Sourcing, 1688 Clone-Reseller Stripping & Origin Factory Isolation
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–25s live reverse visual search × 1688 wholesale cluster × customs exporter cross-check
- **Live Tool Page**: https://api.unitcostlab.com/recipes/visual-image-reverse-factory-vs-reseller-cluster
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/visual-image-reverse-factory-vs-reseller-cluster.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-visual-image-reverse-factory-vs-reseller-cluster": {
      "url": "https://api.unitcostlab.com/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `trace_visual_1688_true_origin_factory`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/visual-image-reverse-factory-vs-reseller-cluster" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"product_image_url":"https://m.media-amazon.com/images/I/71example.jpg","product_keyword_cn":"双层旋转亚克力谷美展示架","target_retail_price_usd":29.99,"max_candidate_offers":15}'
```

### Example Input JSON

```json
{
  "product_image_url": "https://m.media-amazon.com/images/I/71example.jpg",
  "product_keyword_cn": "双层旋转亚克力谷美展示架",
  "target_retail_price_usd": 29.99,
  "max_candidate_offers": 15
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
