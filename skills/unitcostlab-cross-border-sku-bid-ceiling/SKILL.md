---
name: unitcostlab-cross-border-sku-bid-ceiling
description: "Cross-Border Matched SKU Max-FOB Bid Ceiling & Freight Breakeven Pack — Use before quoting a factory PO or negotiating unit FOB to solve pack-normalized retail ceilings, US tariffs, max FOB bid, and freight cliffs. Requires asin_or_url (optional verified freight, FOB quote, HTS code, quantity). Returns pack-normalized in-stock Amazon/Walmart/Shopping medians, exact max FOB per unit/order, and freight breakeven. $0.60/call ($0 on errors). Separates verified quotes from previews; unconfirmed freight never yields order_ready=true."
homepage: https://api.unitcostlab.com/recipes/cross-border-sku-bid-ceiling
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.60"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/cross-border-sku-bid-ceiling
  openapi_url: https://api.unitcostlab.com/openapi/recipes/cross-border-sku-bid-ceiling.json
---

# Cross-Border Matched SKU Max-FOB Bid Ceiling & Freight Breakeven Pack

Use before quoting a factory PO or negotiating unit FOB to solve pack-normalized retail ceilings, US tariffs, max FOB bid, and freight cliffs. Requires asin_or_url (optional verified freight, FOB quote, HTS code, quantity). Returns pack-normalized in-stock Amazon/Walmart/Shopping medians, exact max FOB per unit/order, and freight breakeven. $0.60/call ($0 on errors). Separates verified quotes from previews; unconfirmed freight never yields order_ready=true.

- **Audience**: Cross-border buyers, Amazon/Walmart sellers, and sourcing agents negotiating supplier FOB bids and freight caps
- **Domain**: Cross-Border E-Commerce Sourcing & Procurement Negotiation
- **Pricing**: 60 credits (`$0.60` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–36s live multi-channel retail × 1688 × FBA × USITC tariff reverse-solver
- **Live Tool Page**: https://api.unitcostlab.com/recipes/cross-border-sku-bid-ceiling
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/cross-border-sku-bid-ceiling.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-cross-border-sku-bid-ceiling": {
      "url": "https://api.unitcostlab.com/mcp/recipes/cross-border-sku-bid-ceiling",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `calculate_cross_border_sku_bid_ceiling`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/cross-border-sku-bid-ceiling`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/cross-border-sku-bid-ceiling" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"asin_or_url":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25}'
```

### Example Input JSON

```json
{
  "asin_or_url": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
