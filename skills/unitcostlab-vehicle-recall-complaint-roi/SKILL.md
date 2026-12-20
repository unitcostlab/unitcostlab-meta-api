---
name: unitcostlab-vehicle-recall-complaint-roi
description: "Vehicle campaigns, complaint timing and EV payback — Use before bidding on a used car or EV/hybrid to audit dealer CSV/TSV sheets, vPIC VIN repair evidence, NHTSA safety recalls, pre-recall complaints, and fuel-savings payback. Supply as_of date plus vehicle/VIN data, NHTSA exports, or dealer comparable quotes. Returns open-recall/repair holds, conditional dealer bid cap, and EV energy payback period. $0.06/call ($0 on errors). Evaluates supplied exports only; not a physical mechanical inspection."
homepage: https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: compliance-legal
  pricing_usd: "0.06"
  mcp_url: https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi
  openapi_url: https://api.unitcostlab.com/openapi/vehicle-recall-complaint-roi.json
---

# Vehicle campaigns, complaint timing and EV payback

Use before bidding on a used car or EV/hybrid to audit dealer CSV/TSV sheets, vPIC VIN repair evidence, NHTSA safety recalls, pre-recall complaints, and fuel-savings payback. Supply as_of date plus vehicle/VIN data, NHTSA exports, or dealer comparable quotes. Returns open-recall/repair holds, conditional dealer bid cap, and EV energy payback period. $0.06/call ($0 on errors). Evaluates supplied exports only; not a physical mechanical inspection.

- **Audience**: Fleet safety managers and used car buyers
- **Domain**: Fleet and used vehicle decisions
- **Pricing**: 6 credits (`$0.06` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/vehicle-recall-complaint-roi.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-vehicle-recall-complaint-roi": {
      "url": "https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `vehicle_recall_complaint_roi`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/vehicle-recall-complaint-roi`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"vehicle":{"make":"Example","model":"A","year":2024},"as_of":"2026-06-01","nhtsa_campaigns":[{"vehicle":{"make":"Example","model":"A","year":2024},"campaign_id":"Demo-26","component":"brakes","date":"2026-03-15","park_it":true,"park_outside":false}],"energy":[{"city":"Austin","annual_miles":12000,"premium_usd":4000,"gas_usd_per_gallon":3.5,"baseline_mpg":25,"kwh_per_mile":0.3,"home_usd_kwh":0.12,"fast_usd_kwh":0.47,"home_pct":80}]}'
```

### Example Input JSON

```json
{
  "vehicle": {
    "make": "Example",
    "model": "A",
    "year": 2024
  },
  "as_of": "2026-06-01",
  "nhtsa_campaigns": [
    {
      "vehicle": {
        "make": "Example",
        "model": "A",
        "year": 2024
      },
      "campaign_id": "Demo-26",
      "component": "brakes",
      "date": "2026-03-15",
      "park_it": true,
      "park_outside": false
    }
  ],
  "energy": [
    {
      "city": "Austin",
      "annual_miles": 12000,
      "premium_usd": 4000,
      "gas_usd_per_gallon": 3.5,
      "baseline_mpg": 25,
      "kwh_per_mile": 0.3,
      "home_usd_kwh": 0.12,
      "fast_usd_kwh": 0.47,
      "home_pct": 80
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
