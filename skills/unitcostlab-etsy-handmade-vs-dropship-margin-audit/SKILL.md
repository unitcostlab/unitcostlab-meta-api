---
name: unitcostlab-etsy-handmade-vs-dropship-margin-audit
description: "Etsy Handmade Authenticity vs AliExpress/Temu/1688 Dropship Clone & Margin Audit — Use when auditing whether an Etsy handmade product is genuinely artisan or a 4x+ AliExpress, Temu, or 1688 dropship clone. Requires product_query (optional etsy_url, product_keyword_cn). Returns pack-normalized Etsy unit price, matched AliExpress/Temu/1688/Amazon medians, markup ratio, noise excluded, and dropship verdict. $0.40/call ($0 on errors). Excludes mismatched categories and cheap accessory noise to prevent false dropship flags."
homepage: https://api.unitcostlab.com/recipes/etsy-handmade-vs-dropship-margin-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/etsy-handmade-vs-dropship-margin-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/etsy-handmade-vs-dropship-margin-audit.json
---

# Etsy Handmade Authenticity vs AliExpress/Temu/1688 Dropship Clone & Margin Audit

Use when auditing whether an Etsy handmade product is genuinely artisan or a 4x+ AliExpress, Temu, or 1688 dropship clone. Requires product_query (optional etsy_url, product_keyword_cn). Returns pack-normalized Etsy unit price, matched AliExpress/Temu/1688/Amazon medians, markup ratio, noise excluded, and dropship verdict. $0.40/call ($0 on errors). Excludes mismatched categories and cheap accessory noise to prevent false dropship flags.

- **Audience**: Etsy sellers, boutique buyers, brand protection teams, and e-commerce researchers separating real handmade moats from 4x+ dropshipped clones
- **Domain**: E-Commerce Authenticity, Marketplace Research & Sourcing Arbitrage
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–30s live Etsy × AliExpress × Temu × Amazon × optional 1688 unit-aligned scan
- **Live Tool Page**: https://api.unitcostlab.com/recipes/etsy-handmade-vs-dropship-margin-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/etsy-handmade-vs-dropship-margin-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-etsy-handmade-vs-dropship-margin-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/etsy-handmade-vs-dropship-margin-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_etsy_handmade_vs_dropship_margin`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/etsy-handmade-vs-dropship-margin-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/etsy-handmade-vs-dropship-margin-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"product_query":"ceramic coffee mug","product_keyword_cn":"陶瓷马克杯"}'
```

### Example Input JSON

```json
{
  "product_query": "ceramic coffee mug",
  "product_keyword_cn": "陶瓷马克杯"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
