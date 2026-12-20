---
name: unitcostlab-max-fob-reverse-calc
description: "Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver — Find the highest whole-cent China/HK FOB bid that meets a US retail margin after fees, ads, freight, duties and losses. Compare up to six MOQ quotes, minimum sales, required shelf price, carrier alternatives and FBA resize costs. Read decision.action, max_fob_result.max_unit_fob_usd and meta.status before bidding. Use calculate_cn_us_landed_cost for a forward landed cost breakdown or check_packaging_fee_cliff for standalone FBA/UPS/FedEx optimization. ($0.03/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/max-fob-reverse-calc
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: trade-sourcing
  pricing_usd: "0.03"
  mcp_url: https://api.unitcostlab.com/mcp/max-fob-reverse-calc
  openapi_url: https://api.unitcostlab.com/openapi/max-fob-reverse-calc.json
---

# Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver

Find the highest whole-cent China/HK FOB bid that meets a US retail margin after fees, ads, freight, duties and losses. Compare up to six MOQ quotes, minimum sales, required shelf price, carrier alternatives and FBA resize costs. Read decision.action, max_fob_result.max_unit_fob_usd and meta.status before bidding. Use calculate_cn_us_landed_cost for a forward landed cost breakdown or check_packaging_fee_cliff for standalone FBA/UPS/FedEx optimization.

- **Audience**: Amazon/Shopify sellers, sourcing agents & ERP margin calculators
- **Domain**: Cross-Border Pricing & Sourcing Economics
- **Pricing**: 3 credits (`$0.03` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <15ms deterministic
- **Live Tool Page**: https://api.unitcostlab.com/tools/max-fob-reverse-calc
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/max-fob-reverse-calc.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-max-fob-reverse-calc": {
      "url": "https://api.unitcostlab.com/mcp/max-fob-reverse-calc",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `calculate_max_fob_reverse`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/max-fob-reverse-calc`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/max-fob-reverse-calc" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"retail_price_usd":44.99,"target_net_margin_pct":22,"hts_code":"9503.00.0073","origin_country":"CN","quantity":1000,"shipping_mode":"ocean_lcl","freight_per_unit_usd":0.95,"platform_referral_fee_pct":15,"target_acos_pct":15,"returns_allowance_pct":3,"package_dims":{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4},"supplier_quotes":[{"label":"MOQ 500","moq":500,"quoted_fob_usd":7.5},{"label":"MOQ 1000","moq":1000,"quoted_fob_usd":6.15},{"label":"MOQ 3000","moq":3000,"quoted_fob_usd":5.5}]}'
```

### Example Input JSON

```json
{
  "retail_price_usd": 44.99,
  "target_net_margin_pct": 22,
  "hts_code": "9503.00.0073",
  "origin_country": "CN",
  "quantity": 1000,
  "shipping_mode": "ocean_lcl",
  "freight_per_unit_usd": 0.95,
  "platform_referral_fee_pct": 15,
  "target_acos_pct": 15,
  "returns_allowance_pct": 3,
  "package_dims": {
    "length_cm": 44.5,
    "width_cm": 34,
    "height_cm": 20.8,
    "unit_weight_kg": 1.4
  },
  "supplier_quotes": [
    {
      "label": "MOQ 500",
      "moq": 500,
      "quoted_fob_usd": 7.5
    },
    {
      "label": "MOQ 1000",
      "moq": 1000,
      "quoted_fob_usd": 6.15
    },
    {
      "label": "MOQ 3000",
      "moq": 3000,
      "quoted_fob_usd": 5.5
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
