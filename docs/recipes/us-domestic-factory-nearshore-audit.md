# R56: US Domestic Manufacturer & Nearshoring Anti-Reseller Verification Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-domestic-factory-nearshore-audit` · MCP `audit_us_domestic_factory_nearshore` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a claimed Made-in-USA factory or US nearshoring supplier to separate real domestic plants from virtual mailboxes and import resellers. Requires company_name, product_or_capability, and single-line us_address. Returns Thomasnet match, USPS CMRA/vacancy check, 12m US import bills, USASpending federal awards, GLEIF LEI, and reseller veto. $0.85/call ($0 on errors). OSINT factory truth audit; pass imports_are_raw_materials=true when imports are raw inputs.

- **Domain**: US Reshoring, Industrial Sourcing & Buy-American Verification
- **Built For**: US industrial buyers, defense/federal contractors, and supply-chain teams verifying Made-in-USA manufacturers against hidden import resellers
- **Latency Target**: 5–18s live Thomasnet × USPS CASS/CMRA × US customs imports × USASpending × GLEIF
- **Portal Page**: https://api.unitcostlab.com/recipes/us-domestic-factory-nearshore-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-domestic-factory-nearshore-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-domestic-factory-nearshore-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_name` | string | yes | Claimed US domestic manufacturer legal or DBA name (e.g. "Fastenal Company", "Protolabs"). |
| `product_or_capability` | string | yes | Manufacturing capability or product category to verify on Thomasnet (e.g. "CNC machining", "injection molding"). |
| `us_address` | string | yes | Single-line US plant street address (e.g. "5540 Pioneer Creek Dr, Maple Plain, MN 55359"). |
| `website_domain` | string | no | Optional supplier website domain for DNS/RDAP maturity verification. |
| `linkedin_slug` | string | no | Optional LinkedIn company slug override. |
| `imports_are_raw_materials` | boolean | no | Set true if caller confirmed inbound US customs imports are raw materials/sub-components rather than finished resale goods (default false). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Thomasnet US Industrial Supplier Directory
- USPS Address Deliverability Verification
- Tendata Global Trade Directory
- Tendata Customs Shipment Records
- LinkedIn Company Profiles
- Google Maps Business Reviews

### Official, Public & Analytical Sources

- USASpending.gov Federal Awards API
- GLEIF Global LEI Registry
- OFAC / BIS / UFLPA Sanctions Store
- Native DNS Security Posture

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-domestic-factory-nearshore-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_name":"Proto Labs","product_or_capability":"CNC machining","us_address":"5540 Pioneer Creek Dr, Maple Plain, MN 55359","website_domain":"protolabs.com"}'
```

## Example Input

```json
{
  "company_name": "Proto Labs",
  "product_or_capability": "CNC machining",
  "us_address": "5540 Pioneer Creek Dr, Maple Plain, MN 55359",
  "website_domain": "protolabs.com"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-domestic-factory-nearshore-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VERIFIED_US_DOMESTIC_MANUFACTURER",
  "company_name": "Proto Labs",
  "summary": "Illustrative sanitized R56 (US Domestic Factory Audit) sample report. Call /v1/recipes/us-domestic-factory-nearshore-audit for live data.",
  "industrial_footprint": {
    "thomasnet_directory_matched": false,
    "thomasnet_candidates_found": 12,
    "usps_standardized_address": "sample_usps_standardized_addres",
    "usps_deliverability": "sample_usps_deliverability",
    "usps_cmra_virtual_mailbox": false,
    "usps_vacant_premises": false,
    "usps_address_type": "sample_usps_address_type",
    "maps_facility_reviews_found": 12,
    "linkedin_employees": 12
  },
  "import_reseller_xray": {
    "us_import_rows_12m": 12,
    "customs_directory_matches": 12,
    "imports_treated_as_raw_materials": false,
    "finished_goods_reseller_risk": "HIGH"
  },
  "federal_and_registry_proof": {
    "usaspending_awards_found": 12,
    "usaspending_total_award_usd": 49.99,
    "gleif_lei_active": false,
    "dns_posture_ok": false,
    "sanctions_hit": false,
    "matched_lists": [
      "sample_matched_lists_0"
    ]
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Thomasnet US Industrial Supplier Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "USPS Address Deliverability Verification",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "USASpending.gov Federal Awards API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R56",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R56-sample-001"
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
    "name": "audit_us_domestic_factory_nearshore",
    "arguments": {
      "company_name": "Proto Labs",
      "product_or_capability": "CNC machining",
      "us_address": "5540 Pioneer Creek Dr, Maple Plain, MN 55359",
      "website_domain": "protolabs.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
