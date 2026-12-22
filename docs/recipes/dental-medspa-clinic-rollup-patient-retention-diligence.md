# R84: Clinic & MedSpa Roll-Up Key-Practitioner Dependency & Patient-Churn Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/dental-medspa-clinic-rollup-patient-retention-diligence` · MCP `audit_medical_dental_clinic_acquisition_keyperson_churn_risk` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when underwriting a dental, medspa, or vet clinic roll-up to measure key-doctor review dependency and PE earn-out lockup risk. Requires clinic_name_and_city and clinic_domain (optional founder_or_lead_doctor_name). Returns practitioner Hill diversity, top-doctor share %, institutional traffic mix, staff churn flags, and earn-out veto. $0.45/call ($0 on errors). Clinic roll-up key-person & retention diligence only; no HIPAA EHR access.

- **Domain**: Healthcare Roll-Up M&A Diligence, Key-Practitioner Concentration & Earn-Out Sizing
- **Built For**: Healthcare PE roll-up funds, DSO acquirers, and M&A brokers quantifying founder-doctor personal goodwill dependency before signing all-cash clinic buyouts
- **Latency Target**: 4–18s live Google Maps/Yelp patient reviews × organic keyword mix × staff reviews × Hill concentration
- **Portal Page**: https://api.unitcostlab.com/recipes/dental-medspa-clinic-rollup-patient-retention-diligence
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `clinic_name_and_city` | string | yes | Target dental, medspa, or vet clinic name plus city (e.g. "Tend Dental New York"). |
| `clinic_domain` | string | yes | Clinic official website domain (e.g. "hellotend.com"). |
| `founder_or_lead_doctor_name` | string | no | Optional selling founder or star practitioner name to measure personal-goodwill dependency (e.g. "Dr. Chen"). |
| `yelp_place_id` | string | no | Optional Yelp business alias/ID for cross-platform patient sentiment audit. |
| `asking_ebitda_multiple` | number | no | Optional seller asking EV/EBITDA multiple (e.g. 6.5) to compute risk-adjusted earn-out structure. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Maps Business Reviews
- Ahrefs Organic Search Keyword Portfolio
- Yelp Business Reviews
- Indeed Employee Reviews

### Official, Public & Analytical Sources

- CMS NPPES NPI Healthcare Provider Registry API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/dental-medspa-clinic-rollup-patient-retention-diligence \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"clinic_name_and_city":"Tend Dental New York","clinic_domain":"hellotend.com","asking_ebitda_multiple":7}'
```

## Example Input

```json
{
  "clinic_name_and_city": "Tend Dental New York",
  "clinic_domain": "hellotend.com",
  "asking_ebitda_multiple": 7
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/dental-medspa-clinic-rollup-patient-retention-diligence/sample`). Run a live call for real-time market values.

```json
{
  "clinic_name_and_city": "Tend Dental New York",
  "clinic_domain": "hellotend.com",
  "verdict": "VETO_ALL_CASH_MANDATE_EARNOUT",
  "hard_veto_triggered": false,
  "hard_veto_code": "KEY_DOCTOR_DEPARTURE_CLIFF_VETO",
  "practitioner_concentration": {
    "total_patient_reviews_analyzed": 12,
    "reviews_naming_a_practitioner": 12,
    "unique_practitioners_named": 12,
    "hill_effective_practitioners_d1": 15,
    "top_practitioner_name": "sample_top_practitioner_name",
    "top_practitioner_mention_share_pct": 24.5,
    "top_practitioners": [
      {
        "name": "sample_name",
        "mentions": 12,
        "share_pct": 24.5
      }
    ]
  },
  "institutional_demand_and_staff_health": {
    "organic_keywords_sampled": 12,
    "doctor_name_search_traffic_share_pct": 24.5,
    "institutional_non_doctor_traffic_share_pct": 24.5,
    "employee_reviews_sampled": 12,
    "employee_avg_rating": 4.4,
    "upsell_or_staff_churn_flag_count": 12,
    "npi_registry_status": "INDIVIDUALS_VERIFIED",
    "npi_matched_clinicians_count": 12,
    "npi_organization_records_count": 12
  },
  "deal_structuring_guidance": {
    "recommended_max_cash_at_close_pct": 24.5,
    "recommended_retention_earnout_pct": 24.5,
    "recommended_doctor_lockup_months": 12,
    "asking_ebitda_multiple": 15,
    "adjusted_fair_ebitda_multiple": 15
  },
  "verdict_rationale": "sample_verdict_rationale",
  "recommended_actions": [
    "sample_recommended_actions_0"
  ],
  "sources": [
    {
      "source": "Google Maps Business Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Ahrefs Organic Search Keyword Portfolio",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CMS NPPES NPI Healthcare Provider Registry API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R84",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R84-sample-001"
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
    "name": "audit_medical_dental_clinic_acquisition_keyperson_churn_risk",
    "arguments": {
      "clinic_name_and_city": "Tend Dental New York",
      "clinic_domain": "hellotend.com",
      "asking_ebitda_multiple": 7
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
