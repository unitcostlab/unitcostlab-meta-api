---
name: unitcostlab-transshipment-origin-circumvention-radar
description: "Third-Country Transshipment & US AD/CVD Anti-Circumvention Radar — Use before clearing a Vietnam, ASEAN, or Mexico supplier shipment to detect China transshipment and US AD/CVD anti-circumvention risk. Requires exporter_name, claimed_origin_country (ISO-2), and hs_code_6 (6 digits). Compares inbound China HS6 customs flows vs outbound US exports, local workforce size, and US AD/CVD circumvention orders. $0.85/call ($0 on errors). Customs transshipment and AD/CVD screening only; not formal CBP binding ruling counsel."
homepage: https://api.unitcostlab.com/recipes/transshipment-origin-circumvention-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/transshipment-origin-circumvention-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/transshipment-origin-circumvention-radar.json
---

# Third-Country Transshipment & US AD/CVD Anti-Circumvention Radar

Use before clearing a Vietnam, ASEAN, or Mexico supplier shipment to detect China transshipment and US AD/CVD anti-circumvention risk. Requires exporter_name, claimed_origin_country (ISO-2), and hs_code_6 (6 digits). Compares inbound China HS6 customs flows vs outbound US exports, local workforce size, and US AD/CVD circumvention orders. $0.85/call ($0 on errors). Customs transshipment and AD/CVD screening only; not formal CBP binding ruling counsel.

- **Audience**: US importers, customs brokers, and procurement teams auditing Vietnam/ASEAN/Mexico suppliers for illegal China transshipment and 200%+ AD/CVD clawback liability
- **Domain**: Cross-Border Customs Compliance, Tariff Shift & AD/CVD Anti-Circumvention
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live dual-side customs HS6 × origin-country flows × LinkedIn workforce × AD/CVD scope
- **Live Tool Page**: https://api.unitcostlab.com/recipes/transshipment-origin-circumvention-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/transshipment-origin-circumvention-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-transshipment-origin-circumvention-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/transshipment-origin-circumvention-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_transshipment_adcvd_circumvention`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/transshipment-origin-circumvention-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/transshipment-origin-circumvention-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"exporter_name":"Viet Star Solar Aluminum Co Ltd","claimed_origin_country":"VN","hs_code_6":"760421"}'
```

### Example Input JSON

```json
{
  "exporter_name": "Viet Star Solar Aluminum Co Ltd",
  "claimed_origin_country": "VN",
  "hs_code_6": "760421"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
