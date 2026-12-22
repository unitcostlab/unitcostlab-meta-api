# R79: Biotech Clinical-Trial Silent Primary-Endpoint Switching Forensics

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/clinical-trial-endpoint-amendment-drift-forensics` · MCP `audit_clinical_trial_endpoint_switching_forensics` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before a Phase 2/3 biotech readout to detect primary-endpoint switching, surrogate scale downgrades, or insider sales. Requires nct_id_or_drug (NCT ID or drug name) and sponsor ticker. Compares ClinicalTrials.gov primary vs secondary outcomes, Holm-Bonferroni alpha inflation, literature, and Form 4 sales. $0.85/call ($0 on errors). Clinical trial endpoint drift and insider forensics only; not medical or trading advice.

- **Domain**: Biotech Clinical Catalyst Forensics & Statistical Multiplicity Audit
- **Built For**: Healthcare hedge funds, biotech investors, and pharma BD teams catching late-stage primary-endpoint downgrades and pre-readout insider selling before Phase 3 readouts
- **Latency Target**: 4–18s ClinicalTrials v2 protocol × Scholar literature × Form 4 insiders × options/short
- **Portal Page**: https://api.unitcostlab.com/recipes/clinical-trial-endpoint-amendment-drift-forensics
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/clinical-trial-endpoint-amendment-drift-forensics.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `nct_id_or_drug` | string | yes | ClinicalTrials.gov NCT identifier (e.g. "NCT05432109") or investigational drug name. |
| `ticker` | string | yes | Sponsor biotech public ticker symbol (e.g. "SAVA", "BIIB", "MRNA"). |
| `cik` | string | no | Optional SEC CIK for insider Form 4 lookup (auto-resolved from ticker when omitted). |
| `original_primary_endpoint` | string | no | Optional baseline primary endpoint from earlier protocol/press release to compare against live registry primary outcomes. |
| `reported_p_values` | array | no | Optional raw unadjusted p-values reported across co-primary/subgroup endpoints to compute exact Holm-Bonferroni adjusted minimum p-value. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Scholar Scientific Literature
- SEC Form 4 Insider Filings
- Nasdaq Live Option Chain
- Nasdaq Bi-Monthly Short Interest
- MarketBeat Analyst Consensus

### Official, Public & Analytical Sources

- ClinicalTrials.gov v2 Protocol Registry & Outcome Modules
- Deterministic Holm-Bonferroni Multiplicity Alpha-Inflation Kernel

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/clinical-trial-endpoint-amendment-drift-forensics \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"nct_id_or_drug":"NCT05432109","ticker":"SAVA"}'
```

## Example Input

```json
{
  "nct_id_or_drug": "NCT05432109",
  "ticker": "SAVA"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/clinical-trial-endpoint-amendment-drift-forensics/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ENDPOINT_SWITCHING_RED_FLAG_VETO",
  "nct_id_or_drug": "NCT05432109",
  "ticker": "SAVA",
  "summary": "Illustrative sanitized R79 (Clinical Endpoint Forensics) sample report. Call /v1/recipes/clinical-trial-endpoint-amendment-drift-forensics for live data.",
  "protocol_endpoint_forensics": {
    "nct_id": "sample_nct_id",
    "phase": "sample_phase",
    "overall_status": "sample_overall_status",
    "enrollment_count": 12,
    "primary_outcomes": [
      "sample_primary_outcomes_0"
    ],
    "secondary_outcomes_sample": [
      "sample_secondary_outcomes_sampl"
    ],
    "endpoint_comparison_basis": "CALLER_BASELINE_MATCHED",
    "hard_endpoint_demoted_to_secondary": false,
    "surrogate_promoted_to_primary": false,
    "late_stage_protocol_update_detected": false,
    "multiplicity_alpha_inflation_risk": false,
    "holm_adjusted_min_p": 15
  },
  "insider_and_literature_signals": {
    "scholar_publications_found": 12,
    "open_market_insider_sales_count": 12,
    "open_market_insider_buys_count": 12,
    "faers_adverse_events_count": 12,
    "short_interest_days_to_cover": 15
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Google Scholar Scientific Literature",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC Form 4 Insider Filings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "ClinicalTrials.gov v2 Protocol Registry & Outcome Modules",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R79",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R79-sample-001"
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
    "name": "audit_clinical_trial_endpoint_switching_forensics",
    "arguments": {
      "nct_id_or_drug": "NCT05432109",
      "ticker": "SAVA"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
