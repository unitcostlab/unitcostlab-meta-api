---
name: unitcostlab-cn-us-landed-cost
description: "China to US Landed Cost, Tariff, Freight & Margin Calculator — Use when quoting China/HK-to-US landed cost (中国出口美国/关税), 2026 HTSUS MFN + Sec. 301/232 & 9903.05.31 duties, CBP MPF/HMF, or freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker."
homepage: https://api.unitcostlab.com/tools/cn-us-landed-cost
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: trade-sourcing
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/cn-us-landed-cost
  openapi_url: https://api.unitcostlab.com/openapi/cn-us-landed-cost.json
---

# China to US Landed Cost, Tariff, Freight & Margin Calculator

Use when quoting China/HK-to-US landed cost (中国出口美国/关税), 2026 HTSUS MFN + Sec. 301/232 & 9903.05.31 duties, CBP MPF/HMF, or freight. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags. $0.12/call ($0 on errors). Dated USITC estimate; confirm final entry with a licensed broker.

- **Audience**: Sourcing agents, ERP pricing engines & US importers
- **Domain**: Cross-Border Trade & Customs
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <150ms deterministic / <3s Mode B
- **Live Tool Page**: https://api.unitcostlab.com/tools/cn-us-landed-cost
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/cn-us-landed-cost.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-cn-us-landed-cost": {
      "url": "https://api.unitcostlab.com/mcp/cn-us-landed-cost",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `calculate_cn_us_landed_cost`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cn-us-landed-cost`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/cn-us-landed-cost" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"hts_code":"9504.40.0000","origin_country":"CN","destination_country":"US","unit_fob_usd":2.4,"quantity":500,"shipping_mode":"express_air","unit_weight_kg":0.08,"carton_cm":{"length":50,"width":40,"height":30},"units_per_carton":100,"target_audience":"adult_collectible_14plus","include_cpsc_recalls":false,"compare_shipping":true,"other_costs_usd":150,"pricing":{"sale_price_usd":12.99,"selling_fee_pct":15,"fulfillment_per_unit_usd":2.5,"sellable_units":480,"target_margin_pct":30}}'
```

### Example Input JSON

```json
{
  "hts_code": "9504.40.0000",
  "origin_country": "CN",
  "destination_country": "US",
  "unit_fob_usd": 2.4,
  "quantity": 500,
  "shipping_mode": "express_air",
  "unit_weight_kg": 0.08,
  "carton_cm": {
    "length": 50,
    "width": 40,
    "height": 30
  },
  "units_per_carton": 100,
  "target_audience": "adult_collectible_14plus",
  "include_cpsc_recalls": false,
  "compare_shipping": true,
  "other_costs_usd": 150,
  "pricing": {
    "sale_price_usd": 12.99,
    "selling_fee_pct": 15,
    "fulfillment_per_unit_usd": 2.5,
    "sellable_units": 480,
    "target_margin_pct": 30
  }
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
