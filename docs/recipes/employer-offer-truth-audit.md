# R22: Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/employer-offer-truth-audit` · MCP `audit_employer_offer_truth` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before accepting or negotiating a tech job offer to audit Levels.fyi comp bands, H-1B wages and morale. Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd). Fuses Levels.fyi bands, H-1B LCA wages, Indeed morale and LinkedIn hiring into an offer verdict and counter-offer. $0.45/call ($0 on errors). Not for background checks, payroll tax, or employment law.

- **Domain**: Compensation Benchmarking & Career Due Diligence
- **Built For**: Software engineers, executive candidates, recruiting teams, and comp committees
- **Latency Target**: 5–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/employer-offer-truth-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/employer-offer-truth-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/employer-offer-truth-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_slug` | string | yes | Levels.fyi company slug in lowercase (e.g. "databricks", "google", "airbnb"). |
| `company_name` | string | yes | Employer display name for Indeed reviews, H-1B matching, and LinkedIn hiring checks (e.g. "Databricks"). |
| `job_family_slug` | string | no | Levels.fyi job family slug (e.g. "software-engineer", "product-manager", "data-scientist"). |
| `location_slug` | string | no | Optional Levels.fyi location slug (e.g. "san-francisco-bay-area", "greater-seattle-area"). |
| `offer_total_comp_usd` | number | no | Optional quoted annual total compensation in USD to benchmark against Levels.fyi median/percentiles. |
| `offer_base_usd` | number | no | Optional quoted annual base salary in USD to compare against same-role Levels.fyi base pay and matched H-1B wages. |
| `glassdoor_url` | string | no | Optional full Glassdoor company Overview/Reviews URL (containing numeric E/IE ID) for employer profile enrichment. |
| `h1b_year` | integer | no | H-1B LCA filing year to query on Levels.fyi (2020–2025). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Levels.fyi Employer Profiles
- Levels.fyi Compensation Benchmarks
- Indeed Employee Reviews
- Levels.fyi H-1B LCA Wage Filings
- Glassdoor Employer Profiles
- LinkedIn Job Postings

### Official, Public & Analytical Sources

- Deterministic offer-percentile & paper-equity morale risk scorer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/employer-offer-truth-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_slug":"databricks","company_name":"Databricks","job_family_slug":"software-engineer","offer_total_comp_usd":265000,"offer_base_usd":185000}'
```

## Example Input

```json
{
  "company_slug": "databricks",
  "company_name": "Databricks",
  "job_family_slug": "software-engineer",
  "offer_total_comp_usd": 265000,
  "offer_base_usd": 185000
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/employer-offer-truth-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "STRONG_COMPETITIVE_OFFER",
  "company": "sample_company",
  "job_family": "sample_job_family",
  "summary": "Illustrative sanitized R22 (Employer Offer Truth) sample report. Call /v1/recipes/employer-offer-truth-audit for live data.",
  "compensation_benchmark": {
    "levels_median_total_comp_usd": 49.99,
    "levels_median_base_usd": 49.99,
    "vesting_schedule": "sample_vesting_schedule",
    "h1b_matched_filings": 12,
    "h1b_median_base_usd": 49.99,
    "offer_vs_median_pct": 24.5,
    "negotiation_target_tc_usd": 49.99
  },
  "morale_and_hiring": {
    "indeed_reviews_sampled": 12,
    "indeed_avg_rating": 4.4,
    "indeed_job_security_rating": 4.4,
    "indeed_wlb_rating": 4.4,
    "indeed_comp_rating": 4.4,
    "active_linkedin_openings": 12,
    "glassdoor_size_band": "sample_glassdoor_size_band"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Levels.fyi Employer Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Levels.fyi Compensation Benchmarks",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic offer-percentile & paper-equity morale risk scorer",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R22",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R22-sample-001"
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
    "name": "audit_employer_offer_truth",
    "arguments": {
      "company_slug": "databricks",
      "company_name": "Databricks",
      "job_family_slug": "software-engineer",
      "offer_total_comp_usd": 265000,
      "offer_base_usd": 185000
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
