# R54: Biotech Clinical Trial, FDA Safety, SEC Cash Runway & Options Catalyst Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/biotech-fda-clinical-catalyst-audit` · MCP `audit_biotech_fda_clinical_catalyst` · **99 credits (`$0.99`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before a biotech FDA PDUFA or clinical trial readout to audit ClinicalTrials.gov status, openFDA recalls, SEC cash runway, and options/short risk. Requires ticker (optional drug_name, nct_id, sponsor_name, issuer_cik). Returns trial phase/readout date, openFDA FAERS/recall flags, SEC XBRL cash runway dilution veto, and options/short positioning. $0.99/call ($0 on errors). Clinical catalyst and dilution risk intelligence only; not medical or investment advice.

- **Domain**: Biotech Equities & Clinical Catalyst Risk Intelligence
- **Built For**: Healthcare investors, biotech hedge funds, and pharma BD teams auditing PDUFA/Phase 3 catalysts for cash-runway dilution and safety traps
- **Latency Target**: 5–24s live ClinicalTrials.gov × openFDA × SEC XBRL × Nasdaq options/short
- **Portal Page**: https://api.unitcostlab.com/recipes/biotech-fda-clinical-catalyst-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/biotech-fda-clinical-catalyst-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/biotech-fda-clinical-catalyst-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `ticker` | string | yes | US listed biotech or pharma ticker symbol (e.g. "MRNA", "VRTX", "VKTX"). |
| `drug_name` | string | no | Optional brand, generic, or investigational drug name (e.g. "semaglutide", "VK2735") for ClinicalTrials & openFDA lookup. |
| `nct_id` | string | no | Optional exact ClinicalTrials.gov NCT identifier (e.g. "NCT05254314") to pin the specific pivotal trial. |
| `sponsor_name` | string | no | Optional expected sponsor company name to verify ClinicalTrials.gov lead-sponsor alignment. |
| `issuer_cik` | string | no | Optional numeric SEC EDGAR CIK override for XBRL cash-runway extraction. |
| `cash_and_equivalents_usd` | number | no | Optional caller-supplied cash & marketable securities (USD) override when SEC XBRL cash is missing. |
| `quarterly_cash_burn_usd` | number | no | Optional caller-supplied quarterly operating cash burn (positive USD number) override. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Nasdaq Live Option Chain
- Nasdaq Bi-Monthly Short Interest
- MarketBeat Analyst Consensus
- Google Scholar Scientific Literature

### Official, Public & Analytical Sources

- ClinicalTrials.gov API v2
- openFDA Drugs@FDA / FAERS / Enforcement
- SEC EDGAR XBRL CompanyFacts

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/biotech-fda-clinical-catalyst-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"ticker":"VRTX","drug_name":"suzetrigine","sponsor_name":"Vertex Pharmaceuticals"}'
```

## Example Input

```json
{
  "ticker": "VRTX",
  "drug_name": "suzetrigine",
  "sponsor_name": "Vertex Pharmaceuticals"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/biotech-fda-clinical-catalyst-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_CONVICTION_FUNDED_CATALYST",
  "ticker": "VRTX",
  "summary": "Illustrative sanitized R54 (Biotech FDA Catalyst Audit) sample report. Call /v1/recipes/biotech-fda-clinical-catalyst-audit for live data.",
  "clinical_trial_audit": {
    "nct_id": "sample_nct_id",
    "study_title": "sample_study_title",
    "lead_sponsor": "sample_lead_sponsor",
    "sponsor_aligned": false,
    "overall_status": "sample_overall_status",
    "phases": [
      "sample_phases_0"
    ],
    "enrollment_count": 12,
    "primary_completion_date": "2026-12-20",
    "months_to_primary_completion": 15
  },
  "fda_regulatory_and_safety": {
    "approved_applications_found": 12,
    "faers_serious_reports": 12,
    "enforcement_recalls_found": 12,
    "class_i_recall_detected": false
  },
  "cash_runway_vs_readout": {
    "cash_and_short_term_usd": 49.99,
    "quarterly_operating_burn_usd": 4.4,
    "cash_runway_months": 15,
    "runway_buffer_months": 15,
    "pre_readout_dilution_veto": false,
    "source": "sec_xbrl"
  },
  "market_positioning": {
    "options_implied_move_pct": 24.5,
    "short_interest_shares": 15,
    "days_to_cover": 15,
    "wall_street_consensus": "sample_wall_street_consensus",
    "recent_scholar_papers_found": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Nasdaq Live Option Chain",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Nasdaq Bi-Monthly Short Interest",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "ClinicalTrials.gov API v2",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R54",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R54-sample-001"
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
    "name": "audit_biotech_fda_clinical_catalyst",
    "arguments": {
      "ticker": "VRTX",
      "drug_name": "suzetrigine",
      "sponsor_name": "Vertex Pharmaceuticals"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **99 credits** (`$0.99` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
