# UnitCostLab — Vehicle campaigns, complaint timing and EV payback (Remote MCP Server)

Use before bidding on a used car or EV/hybrid to audit dealer CSV/TSV sheets, vPIC VIN repair evidence, NHTSA safety recalls, pre-recall complaints, and fuel-savings payback. Supply as_of date plus vehicle/VIN data, NHTSA exports, or dealer comparable quotes. Returns open-recall/repair holds, conditional dealer bid cap, and EV energy payback period. $0.06/call ($0 on errors). Evaluates supplied exports only; not a physical mechanical inspection.

- **MCP Tool Name**: `vehicle_recall_complaint_roi`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/vehicle-recall-complaint-roi.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/vehicle-recall-complaint-roi`
- **Category**: Compliance, HR & Ad QA (`Fleet and used vehicle decisions`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-vehicle-recall-complaint-roi": {
      "url": "https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `vehicle` — Target vehicle specs (VIN, year, make, model, trim, mileage, asking price).
- `as_of` *(required)* — Evaluation cutoff date in YYYY-MM-DD or ISO-8601 format used to gate time-sensitive rules and records.
- `nhtsa_campaigns` — NHTSA recall campaign records or CSV/TSV export rows for the vehicle model year.
- `lookup_only` — Generate the official model query offline from a model, vPIC or offer. No campaign decision or bid.
- `campaigns_as_of` — Model snapshot date. Same-day evidence required for individual review.
- `nhtsa_response` — Original recallsByVehicle response, request_url and retrieved_on. Use instead of nhtsa_campaigns.
- `nhtsa_export` — Unedited recallsByVehicle JSON. Without request_url supply campaigns_as_of and complete make/model/year on every record.
- `vin_evidence` — VIN-specific vPIC decode and dealer/OEM recall repair completion evidence.
- `quote_export` — Authorized exports only. Choose target and gas alternative by VIN. All remaining listings are screened as comparables. Maximum 100 comparables.
- `vpic_response` — Authorized DecodeVinValuesExtended JSON for one cleanly decoded US VIN. Identifies a model, never repair status.
- `complaints` — NHTSA owner safety complaint records used to measure pre-recall defect trends.
- `energy` — Fuel/electricity price and annual mileage assumptions for ICE vs EV/hybrid payback calculation.
- `offer` — Target dealer bid structure, fees, and repair-deduction assumptions.
- `comparables` — Independent market comparable vehicle listings used to anchor a conditional bid cap.
- `gas_alternative` — With offer, derive the premium directly and intersect all ownership scenarios with the independent EV market ceiling.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"vehicle":{"make":"Example","model":"A","year":2024},"as_of":"2026-06-01","nhtsa_campaigns":[{"vehicle":{"make":"Example","model":"A","year":2024},"campaign_id":"Demo-26","component":"brakes","date":"2026-03-15","park_it":true,"park_outside":false}],"energy":[{"city":"Austin","annual_miles":12000,"premium_usd":4000,"gas_usd_per_gallon":3.5,"baseline_mpg":25,"kwh_per_mile":0.3,"home_usd_kwh":0.12,"fast_usd_kwh":0.47,"home_pct":80}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/vehicle-recall-complaint-roi.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-vehicle-recall-complaint-roi
