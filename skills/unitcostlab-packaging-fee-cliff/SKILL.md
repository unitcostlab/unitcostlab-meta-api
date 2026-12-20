---
name: unitcostlab-packaging-fee-cliff
description: "Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer — Optimize box dimensions to escape 2026 US Amazon FBA size-tier jumps and UPS/FedEx Ground AHS, LPS, and DIM-weight surcharge cliffs. Use when checking whether trimming millimeters off length, width, or height cuts fulfillment fees, calculating bulge tolerance and carton fit, or comparing merchant contract quotes. Returns exact factory_outer_mm targets, acceptance limits, annual net savings, and tooling payback. For China-to-US customs duties and ocean/air freight use calculate_cn_us_landed_cost; for reverse FOB bidding use calculate_max_fob_reverse. Covers non-apparel US FBA and contiguous-US Ground. ($0.12/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/packaging-fee-cliff
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: trade-sourcing
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/packaging-fee-cliff
  openapi_url: https://api.unitcostlab.com/openapi/packaging-fee-cliff.json
---

# Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer

Optimize box dimensions to escape 2026 US Amazon FBA size-tier jumps and UPS/FedEx Ground AHS, LPS, and DIM-weight surcharge cliffs. Use when checking whether trimming millimeters off length, width, or height cuts fulfillment fees, calculating bulge tolerance and carton fit, or comparing merchant contract quotes. Returns exact factory_outer_mm targets, acceptance limits, annual net savings, and tooling payback. For China-to-US customs duties and ocean/air freight use calculate_cn_us_landed_cost; for reverse FOB bidding use calculate_max_fob_reverse. Covers non-apparel US FBA and contiguous-US Ground.

- **Audience**: Amazon FBA sellers, 3PL optimizers & packaging engineers
- **Domain**: Parcel Logistics & Fulfillment
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms deterministic
- **Live Tool Page**: https://api.unitcostlab.com/tools/packaging-fee-cliff
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/packaging-fee-cliff.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-packaging-fee-cliff": {
      "url": "https://api.unitcostlab.com/mcp/packaging-fee-cliff",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_packaging_fee_cliff`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/packaging-fee-cliff`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/packaging-fee-cliff" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4,"channels":["amazon_fba_us","ups_ground","fedex_ground"],"unit_price_usd":29.99,"zone":"5_6","annual_units":12000,"tolerance_mm":2}'
```

### Example Input JSON

```json
{
  "length_cm": 44.5,
  "width_cm": 34,
  "height_cm": 20.8,
  "unit_weight_kg": 1.4,
  "channels": [
    "amazon_fba_us",
    "ups_ground",
    "fedex_ground"
  ],
  "unit_price_usd": 29.99,
  "zone": "5_6",
  "annual_units": 12000,
  "tolerance_mm": 2
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
