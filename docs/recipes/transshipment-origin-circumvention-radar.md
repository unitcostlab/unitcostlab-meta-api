# R74: Third-Country Transshipment & US AD/CVD Anti-Circumvention Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/transshipment-origin-circumvention-radar` · MCP `audit_transshipment_adcvd_circumvention` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before clearing a Vietnam, ASEAN, or Mexico supplier shipment to detect China transshipment and US AD/CVD anti-circumvention risk. Requires exporter_name, claimed_origin_country (ISO-2), and hs_code_6 (6 digits). Compares inbound China HS6 customs flows vs outbound US exports, local workforce size, and US AD/CVD circumvention orders. $0.85/call ($0 on errors). Customs transshipment and AD/CVD screening only; not formal CBP binding ruling counsel.

- **Domain**: Cross-Border Customs Compliance, Tariff Shift & AD/CVD Anti-Circumvention
- **Built For**: US importers, customs brokers, and procurement teams auditing Vietnam/ASEAN/Mexico suppliers for illegal China transshipment and 200%+ AD/CVD clawback liability
- **Latency Target**: 4–18s live dual-side customs HS6 × origin-country flows × LinkedIn workforce × AD/CVD scope
- **Portal Page**: https://api.unitcostlab.com/recipes/transshipment-origin-circumvention-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/transshipment-origin-circumvention-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/transshipment-origin-circumvention-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `exporter_name` | string | yes | Legal or trading name of the third-country exporter/supplier (e.g. "Viet Star Solar Aluminum Co Ltd"). |
| `claimed_origin_country` | string | yes | ISO-2 country code claimed as country of origin on the invoice/CO (e.g. "VN", "MX", "MY", "TH"). |
| `hs_code_6` | string | yes | 6-digit Harmonized System (HS6) commodity code exported to the US (e.g. "760421", "854143"). |
| `destination_country` | string | no | ISO-2 destination market country code (default "US"). |
| `lookback_months` | integer | no | Customs shipment lookback window in months for inbound vs outbound comparison (default 12). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Tendata Customs Origin-Country Breakdown
- Tendata Customs HS6 Commodity Breakdown
- Tendata Global Trade Directory
- Tendata Customs Shipment Records
- LinkedIn Company Profiles

### Official, Public & Analytical Sources

- USITC Harmonized Tariff Schedule (HTS) Live REST API
- US Commerce ITA AD/CVD Scope & Anti-Circumvention Watchlist (Rule Table)
- Local BIS CSL / OFAC SDN / DHS UFLPA Sanctions Screening

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/transshipment-origin-circumvention-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"exporter_name":"Viet Star Solar Aluminum Co Ltd","claimed_origin_country":"VN","hs_code_6":"760421"}'
```

## Example Input

```json
{
  "exporter_name": "Viet Star Solar Aluminum Co Ltd",
  "claimed_origin_country": "VN",
  "hs_code_6": "760421"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/transshipment-origin-circumvention-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ADCVD_CIRCUMVENTION_VETO",
  "exporter_name": "Viet Star Solar Aluminum Co Ltd",
  "claimed_origin_country": "VN",
  "hs_code_6": "760421",
  "summary": "Illustrative sanitized R74 (Transshipment AD/CVD Radar) sample report. Call /v1/recipes/transshipment-origin-circumvention-radar for live data.",
  "tariff_shift_forensics": {
    "inbound_cn_hs6_codes": [
      "sample_inbound_cn_hs6_codes_0"
    ],
    "outbound_hs6_codes": [
      "sample_outbound_hs6_codes_0"
    ],
    "dual_side_hs_verified": false,
    "outbound_matches_declared_hs6": false,
    "same_hs6_passthrough_detected": false,
    "same_hs4_passthrough_detected": false,
    "china_inbound_value_share_pct": 24.5,
    "inbound_customs_shipments": 12,
    "outbound_us_shipments": 12,
    "inbound_to_outbound_coupling_ratio": 15
  },
  "adcvd_and_workforce_checks": {
    "adcvd_circumvention_order_hit": false,
    "adcvd_order_verification_status": "WATCHLIST_MATCH_PENDING_LIVE_COMMERCE_ITA_VERIFICATION",
    "usitc_hts_verified": false,
    "usitc_hts_description": "sample_usitc_hts_description",
    "matched_order_title": "sample_matched_order_title",
    "statutory_duty_exposure_range": "sample_statutory_duty_exposure_",
    "linkedin_employee_count": 12,
    "workforce_below_manufacturing_floor": false,
    "sanctions_hits_count": 12
  },
  "required_factory_proof_checklist": [
    "sample_required_factory_proof_c"
  ],
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Tendata Customs Origin-Country Breakdown",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Tendata Customs HS6 Commodity Breakdown",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "USITC Harmonized Tariff Schedule (HTS) Live REST API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R74",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R74-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_transshipment_adcvd_circumvention",
    "arguments": {
      "exporter_name": "Viet Star Solar Aluminum Co Ltd",
      "claimed_origin_country": "VN",
      "hs_code_6": "760421"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
