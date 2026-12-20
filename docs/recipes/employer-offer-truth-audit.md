# R22: Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/employer-offer-truth-audit` · MCP `audit_employer_offer_truth` · **45 credits (`$0.45`)** · Upstream Cost Cap `$0.1000` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `levels_company` | `levels.fyi:/get_company_overview` | Required | `$0.01` | `default` | Levels.fyi tech employer overview, vesting schedule, HQ, ticker and supported job families |
| `levels_salary_data` | `levels.fyi:/get_salary_data` | Required | `$0.01` | `default` | Levels.fyi company & job-family level bands with base/bonus/stock total-comp percentiles |
| `indeed_company_reviews` | `everyinfra:/indeed/company_reviews` | Required | `$0.001389` | `default` | Indeed employee reviews capped to 20 rows: pay, culture, job security, management & work-life sub-ratings |
| `levels_h1b_salaries` | `levels.fyi:/get_h1b_salaries` | Optional | `$0.01` | `default` | Levels.fyi verified H-1B visa LCA salary filings by year with wage, title, location and status |
| `glassdoor_profile` | `everyinfra:/glassdoor/profile` | Optional | `$0.001389` | `default` | Glassdoor employer overview, headcount/revenue band, awards and competitor benchmarks |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1000`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
