# #35 Vehicle campaigns, complaint timing and EV payback

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/vehicle-recall-complaint-roi) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/vehicle-recall-complaint-roi.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fvehicle-recall-complaint-roi/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi` (`vehicle_recall_complaint_roi`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/vehicle-recall-complaint-roi` (`v1.6.1`, `status: active`)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Fleet and used vehicle decisions  
> **Target Audience:** Fleet safety managers and used car buyers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before bidding on a used car or EV/hybrid to audit dealer CSV/TSV sheets, vPIC VIN repair evidence, NHTSA safety recalls, pre-recall complaints, and fuel-savings payback. Supply as_of date plus vehicle/VIN data, NHTSA exports, or dealer comparable quotes. Returns open-recall/repair holds, conditional dealer bid cap, and EV energy payback period. $0.06/call ($0 on errors). Evaluates supplied exports only; not a physical mechanical inspection.

**Tags:** `nhtsa` `recalls` `ev` `payback`

## Supported Scenarios (5 Built-In Presets)

- **Prioritize a model-year safety review** — Check severe campaigns before estimating an EV premium.
- **Measure the gap from initial complaint to campaign** — Exclude duplicate complaints and reports after the cutoff.
- **Compare city-level fuel and charging economics** — Test home and rapid charging mixes for two cities.
- **Screen a low vehicle bid for recall follow-up** — Require another source, matching trim, condition and a similar odometer.
- **Verify a repair receipt before returning a fleet vehicle to service** — Retain the fire risk warning for VIN review even with a receipt. Exclude the stop-driving campaign for a different model year.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `vehicle` | object ({ make, model, year }) | No | — | Target vehicle specs (VIN, year, make, model, trim, mileage, asking price). |
| `as_of` | string | **Yes** | format: `date` | Evaluation cutoff date in YYYY-MM-DD or ISO-8601 format used to gate time-sensitive rules and records. |
| `nhtsa_campaigns` | array<object ({ vehicle, campaign_id, component, date, park_it, ... })> \| null | No | — | NHTSA recall campaign records or CSV/TSV export rows for the vehicle model year. |
| `lookup_only` | boolean | No | — | Generate the official model query offline from a model, vPIC or offer. No campaign decision or bid. |
| `campaigns_as_of` | string | No | format: `date` | Model snapshot date. Same-day evidence required for individual review. |
| `nhtsa_response` | object ({ request_url, retrieved_on, response }) | No | — | Original recallsByVehicle response, request_url and retrieved_on. Use instead of nhtsa_campaigns. |
| `nhtsa_export` | object ({ Count, Message, results }) | No | — | Unedited recallsByVehicle JSON. Without request_url supply campaigns_as_of and complete make/model/year on every record. |
| `vin_evidence` | object ({ vin, manufacturer_report, repair_orders }) | No | — | VIN-specific vPIC decode and dealer/OEM recall repair completion evidence. |
| `quote_export` | object ({ files, offer_vin, gas_vin, ev_setup_usd }) | No | — | Authorized exports only. Choose target and gas alternative by VIN. All remaining listings are screened as comparables. Maximum 100 comparables. |
| `vpic_response` | object ({ Count, Message, SearchCriteria, Results }) | No | — | Authorized DecodeVinValuesExtended JSON for one cleanly decoded US VIN. Identifies a model, never repair status. |
| `complaints` | array<object ({ id, vehicle, component, date })> | No | default: `[]`, maxItems: `500` | NHTSA owner safety complaint records used to measure pre-recall defect trends. |
| `energy` | array<object ({ city, annual_miles, premium_usd, gas_usd_per_gallon, baseline_mpg, ... })> | No | default: `[]`, maxItems: `25` | Fuel/electricity price and annual mileage assumptions for ICE vs EV/hybrid payback calculation. |
| `offer` | object ({ source, vehicle, trim, condition, miles, ... }) | No | — | Target dealer bid structure, fees, and repair-deduction assumptions. |
| `comparables` | array<object ({ source, vehicle, trim, condition, miles, ... })> | No | default: `[]`, maxItems: `100` | Independent market comparable vehicle listings used to anchor a conditional bid cap. |
| `gas_alternative` | object ({ price_usd, quoted_on, valid_through, ev_setup_usd }) | No | — | With offer, derive the premium directly and intersect all ownership scenarios with the independent EV market ceiling. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/vehicle-recall-complaint-roi` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/vehicle-recall-complaint-roi` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `vehicle_recall_complaint_roi`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "vehicle_recall_complaint_roi",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/vehicle-recall-complaint-roi` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Prioritize a model-year safety review](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/prioritize-a-model-year-safety-review) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
