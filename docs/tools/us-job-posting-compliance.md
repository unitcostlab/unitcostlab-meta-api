# #6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/us-job-posting-compliance) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/us-job-posting-compliance.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fus-job-posting-compliance/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/us-job-posting-compliance`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/us-job-posting-compliance` (`check_us_job_posting_compliance`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/us-job-posting-compliance` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** HR & Recruiting Compliance  
> **Target Audience:** ATS workflows, HR ops teams & multi-state job-board syndication agents  
> **Latency Target:** <25ms deterministic · **Execution Mode:** Pure deterministic local engine

## Overview

Use before publishing US ATS/Greenhouse/Ashby job posts to audit 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE) and board salary drift. Supply job_title and source_job payload (locations, pay range, benefits, remote scope). Returns BLOCK/REVIEW/PASS gate, exact field diffs, and statutory citations to avoid fines. $0.12/call ($0 on errors). No live URL fetching or legal certification.

**Tags:** `hr-compliance` `pay-transparency` `salary-transparency` `us-employment-law` `ats-audit` `greenhouse-api` `ashby` `job-board-diff` `remote-hiring-compliance` `recruiting-automation`

## Supported Scenarios (2 Built-In Presets)

- **US Remote Job Posting Pay Transparency Audit (18 Jurisdictions)** — Separate active posting duties from Delaware’s future effective date and flag missing disclosures by jurisdiction.
- **Greenhouse vs. Job Board Salary Range Check** — Compare Greenhouse base pay in cents with a board salary snippet. Catch the change from $160k to $190k.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `as_of_date` | string | No | format: `date` | Reference valuation or legal effective date in YYYY-MM-DD format (defaults to current UTC date). |
| `job_title` | string | **Yes** | minLen: `2`, maxLen: `200` | Role title being published (e.g., Senior Backend Engineer). |
| `target_jurisdictions` | array<string> | **Yes** | minItems: `1`, maxItems: `25` | Work locations, not ad audiences. NYC and NJ_JERSEY_CITY include the parent state. US_ALL screens tracked states only. |
| `is_remote` | boolean | No | default: `false` | Set true if the role can be performed remotely from US jurisdictions. |
| `remote_eligible_states` | array<string> | No | maxItems: `55` | Additional eligible work locations. ALL or US_ALL expands to tracked states, not every municipality. |
| `employer_headcount_total` | integer | No | min: `1`, max: `10000000` | Total employer headcount used to check state employee-threshold applicability. |
| `employer_headcount_by_state` | object | No | — | Local counts use distinct city keys, e.g. NYC. MA uses prior calendar year average payroll headcount at a MA primary worksite. |
| `reports_to_office_state` | string \| null | No | — | Actual reporting worksite/supervisor state. Null confirms no US reporting nexus. |
| `recruiting_context` | enum (`direct_hire`, `employment_agency`, `temp_client_assignment`) | No | default: `"direct_hire"` | NY/NYC: a temporary assignment with a client differs from hiring staff for the agency itself. |
| `nyc_domestic_worker` | boolean | No | — | NYC employer has at least one domestic worker in the city. |
| `ny_presence_is_incidental_only` | boolean | No | default: `false` | Set true if NY work contact is purely incidental (affects NY state/NYC thresholds). |
| `ny_job_description_exists` | boolean | No | — | Whether a job description exists independently of whether the ad included it. |
| `wa_does_business` | boolean | No | — | Employer engages in business in WA. Zero local employees alone does not settle this. |
| `ma_prior_year_average` | number | No | min: `0`, max: `10000000` | Average prior-year MA primary-workplace headcount across all pay periods, without rounding. Overrides the MA dictionary value. |
| `nj_weeks_with_10_employees` | integer | No | min: `0`, max: `53` | Calendar weeks the employer met the 10-employee threshold for NJ coverage. |
| `nj_employer_nexus` | boolean | No | — | Employer does business, employs people, or takes qualifying applications within NJ. |
| `nj_staffing_context` | enum (`ordinary`, `registered_future_pool`, `specific_temp_opening`) | No | default: `"ordinary"` | NJ staffing exception: a registered temp/consulting firm advertising future opportunities only, or recruiting a specific temporary vacancy. |
| `nj_direct_package_disclosed` | boolean | No | — | NJ staffing firm provided pay, benefits and other compensation directly at interview or hire. |
| `jersey_city_principal_place` | boolean | No | — | The employer has its principal place of business in Jersey City. |
| `dc_or_federal_government` | boolean | No | — | DC coverage excludes the District and federal governments as employers. |
| `hi_public_collective_bargaining` | boolean | No | — | HI public employment with compensation determined by collective bargaining. |
| `vt_predominant_remote_work` | boolean | No | — | Remote position predominantly serves an office or worksite physically in Vermont. |
| `de_remote_qualifies` | boolean | No | — | Noninternational remote job offered by a Delaware-based employer under §709C(h). |
| `is_internal_promotion` | boolean | No | default: `false` | Internal-only promotion or transfer. Excludes externally published jobs. |
| `internal_application_submitted` | boolean | No | — | NV: employee applied for the internal transfer or promotion. |
| `is_authorized_posting` | boolean | No | default: `true` | Set true to confirm the posting is employer-authorized rather than a third-party scrape. |
| `hiring_stage` | enum (`posting`, `before_first_interview`, `interview_completed`, `offer`, `hired`) | No | default: `"posting"` | Measure disclosure obligations at this recruiting milestone. Never include candidate details. |
| `wage_range_requested` | boolean | No | — | The applicant or employee requested the wage range. |
| `wage_range_disclosed` | boolean | No | — | Wage range or rate was provided directly by the relevant statutory trigger. |
| `healthcare_disclosed_before_interview` | boolean | No | — | DC: existence of healthcare benefits disclosed before first interview. |
| `external_posting_date` | string | No | format: `date` | IL: first external publication date, YYYY-MM-DD. Used for the 14-calendar-day clock. |
| `internal_notice_date` | string | No | format: `date` | IL: date the opportunity was communicated to employees. |
| `include_source_links` | boolean | No | default: `false` | Expand each tracked jurisdiction with an official source URL. |
| `source_job` | object ({ job_id, revision, observed_on, posting_text, pay_min, ... }) \| object ({ as_of_at, greenhouse_json, orders_json, receipts_json }) | **Yes** | — | Canonical ATS job object (locations, pay range, benefits, deadline, and optional syndicated board copies). |
| `expected_channels` | array<string> | No | minItems: `1`, maxItems: `20` | Destination list from one ATS publish job. Match one authorized copy per channel, job_id, revision and observed_on. |
| `published_variants` | array<object ({ job_id, revision, observed_on, posting_text, pay_min, ... })> | No | maxItems: `20` | Omit for a source-only screen. [] means no channel copies received and needs review. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/us-job-posting-compliance" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "as_of_date": "2026-12-20",
  "job_title": "Senior Backend Engineer (Remote US)",
  "target_jurisdictions": [
    "CA",
    "CO",
    "NY",
    "WA",
    "DE"
  ],
  "is_remote": true,
  "remote_eligible_states": [
    "CA",
    "CO",
    "NY",
    "WA",
    "DE"
  ],
  "reports_to_office_state": "CA",
  "employer_headcount_total": 120,
  "employer_headcount_by_state": {
    "CA": 35,
    "CO": 4,
    "NY": 18,
    "WA": 12,
    "DE": 2
  },
  "source_job": {
    "pay_min": 180000,
    "pay_max": 225000,
    "pay_period": "annual",
    "pay_basis": "base_only",
    "has_benefits_summary": true,
    "has_application_deadline": true,
    "has_job_description": true,
    "canonical_url": "https://careers.example.com/jobs/senior-backend-engineer-4821"
  },
  "published_variants": [
    {
      "channel": "greenhouse_api",
      "pay_min": null,
      "pay_max": null,
      "has_benefits_summary": false,
      "has_application_deadline": true,
      "has_job_description": true,
      "url": "https://boards.greenhouse.io/example/jobs/4821"
    },
    {
      "channel": "linkedin",
      "pay_min": 180000,
      "pay_max": 260000,
      "pay_basis": "ote_combined",
      "has_benefits_summary": true,
      "has_application_deadline": true,
      "has_job_description": true,
      "url": "https://www.linkedin.com/jobs/search/"
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/us-job-posting-compliance` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/us-job-posting-compliance` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_us_job_posting_compliance`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_us_job_posting_compliance",
    "arguments": {
      "as_of_date": "2026-12-20",
      "job_title": "Senior Backend Engineer (Remote US)",
      "target_jurisdictions": [
        "CA",
        "CO",
        "NY",
        "WA",
        "DE"
      ],
      "is_remote": true,
      "remote_eligible_states": [
        "CA",
        "CO",
        "NY",
        "WA",
        "DE"
      ],
      "reports_to_office_state": "CA",
      "employer_headcount_total": 120,
      "employer_headcount_by_state": {
        "CA": 35,
        "CO": 4,
        "NY": 18,
        "WA": 12,
        "DE": 2
      },
      "source_job": {
        "pay_min": 180000,
        "pay_max": 225000,
        "pay_period": "annual",
        "pay_basis": "base_only",
        "has_benefits_summary": true,
        "has_application_deadline": true,
        "has_job_description": true,
        "canonical_url": "https://careers.example.com/jobs/senior-backend-engineer-4821"
      },
      "published_variants": [
        {
          "channel": "greenhouse_api",
          "pay_min": null,
          "pay_max": null,
          "has_benefits_summary": false,
          "has_application_deadline": true,
          "has_job_description": true,
          "url": "https://boards.greenhouse.io/example/jobs/4821"
        },
        {
          "channel": "linkedin",
          "pay_min": 180000,
          "pay_max": 260000,
          "pay_basis": "ote_combined",
          "has_benefits_summary": true,
          "has_application_deadline": true,
          "has_job_description": true,
          "url": "https://www.linkedin.com/jobs/search/"
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/us-job-posting-compliance` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [US Remote Job Posting Pay Transparency Audit (18 Jurisdictions)](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/us-remote-job-posting-pay-transparency-audit-18-jurisdictions) (`unitcostlab-meta-api`)
- [Greenhouse vs. Job Board Salary Range Check](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/greenhouse-vs-job-board-salary-range-check) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
