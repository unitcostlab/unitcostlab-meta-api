---
name: unitcostlab-us-compliance-guard
description: "US Product Compliance, CPSC eFiling & Listing Copy Linter — Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication."
homepage: https://api.unitcostlab.com/tools/us-compliance-guard
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: compliance-legal
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/us-compliance-guard
  openapi_url: https://api.unitcostlab.com/openapi/us-compliance-guard.json
---

# US Product Compliance, CPSC eFiling & Listing Copy Linter

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

- **Audience**: Catalog QA pipelines, compliance teams & listing agents
- **Domain**: Product Safety & Marketplace Compliance
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <50ms local / <3s live CPSC recall
- **Live Tool Page**: https://api.unitcostlab.com/tools/us-compliance-guard
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/us-compliance-guard.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-compliance-guard": {
      "url": "https://api.unitcostlab.com/mcp/us-compliance-guard",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_us_product_compliance`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-compliance-guard`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/us-compliance-guard" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"product_description":"14+ collectible trading card booster box with acrylic deck holder and magnetic clasp","hts_code":"9504.40.0000","upc":"019621412345","target_audience":"adult_collectible_14plus","material_flags":["magnets"],"sales_channel":"amazon_us","include_cpsc_recalls":true}'
```

### Example Input JSON

```json
{
  "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
  "hts_code": "9504.40.0000",
  "upc": "019621412345",
  "target_audience": "adult_collectible_14plus",
  "material_flags": [
    "magnets"
  ],
  "sales_channel": "amazon_us",
  "include_cpsc_recalls": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
