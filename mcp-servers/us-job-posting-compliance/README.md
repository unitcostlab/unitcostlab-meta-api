# UnitCostLab — US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate (Remote MCP Server)

Use before publishing US ATS/Greenhouse/Ashby job posts to audit 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE) and board salary drift. Supply job_title and source_job payload (locations, pay range, benefits, remote scope). Returns BLOCK/REVIEW/PASS gate, exact field diffs, and statutory citations to avoid fines. $0.12/call ($0 on errors). No live URL fetching or legal certification.

- **MCP Tool Name**: `check_us_job_posting_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/us-job-posting-compliance`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/us-job-posting-compliance`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/us-job-posting-compliance.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-job-posting-compliance`
- **Category**: Compliance, HR & Ad QA (`HR & Recruiting Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-job-posting-compliance": {
      "url": "https://api.unitcostlab.com/mcp/us-job-posting-compliance",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `as_of_date` — Reference valuation or legal effective date in YYYY-MM-DD format (defaults to current UTC date).
- `job_title` *(required)* — Role title being published (e.g., Senior Backend Engineer).
- `target_jurisdictions` *(required)* — Work locations, not ad audiences. NYC and NJ_JERSEY_CITY include the parent state. US_ALL screens tracked states only.
- `is_remote` — Set true if the role can be performed remotely from US jurisdictions.
- `remote_eligible_states` — Additional eligible work locations. ALL or US_ALL expands to tracked states, not every municipality.
- `employer_headcount_total` — Total employer headcount used to check state employee-threshold applicability.
- `employer_headcount_by_state` — Local counts use distinct city keys, e.g. NYC. MA uses prior calendar year average payroll headcount at a MA primary worksite.
- `reports_to_office_state` — Actual reporting worksite/supervisor state. Null confirms no US reporting nexus.
- `recruiting_context` — NY/NYC: a temporary assignment with a client differs from hiring staff for the agency itself.
- `nyc_domestic_worker` — NYC employer has at least one domestic worker in the city.
- `ny_presence_is_incidental_only` — Set true if NY work contact is purely incidental (affects NY state/NYC thresholds).
- `ny_job_description_exists` — Whether a job description exists independently of whether the ad included it.
- `wa_does_business` — Employer engages in business in WA. Zero local employees alone does not settle this.
- `ma_prior_year_average` — Average prior-year MA primary-workplace headcount across all pay periods, without rounding. Overrides the MA dictionary value.
- `nj_weeks_with_10_employees` — Calendar weeks the employer met the 10-employee threshold for NJ coverage.
- `nj_employer_nexus` — Employer does business, employs people, or takes qualifying applications within NJ.
- `nj_staffing_context` — NJ staffing exception: a registered temp/consulting firm advertising future opportunities only, or recruiting a specific temporary vacancy.
- `nj_direct_package_disclosed` — NJ staffing firm provided pay, benefits and other compensation directly at interview or hire.
- `jersey_city_principal_place` — The employer has its principal place of business in Jersey City.
- `dc_or_federal_government` — DC coverage excludes the District and federal governments as employers.
- `hi_public_collective_bargaining` — HI public employment with compensation determined by collective bargaining.
- `vt_predominant_remote_work` — Remote position predominantly serves an office or worksite physically in Vermont.
- `de_remote_qualifies` — Noninternational remote job offered by a Delaware-based employer under §709C(h).
- `is_internal_promotion` — Internal-only promotion or transfer. Excludes externally published jobs.
- `internal_application_submitted` — NV: employee applied for the internal transfer or promotion.
- `is_authorized_posting` — Set true to confirm the posting is employer-authorized rather than a third-party scrape.
- `hiring_stage` — Measure disclosure obligations at this recruiting milestone. Never include candidate details.
- `wage_range_requested` — The applicant or employee requested the wage range.
- `wage_range_disclosed` — Wage range or rate was provided directly by the relevant statutory trigger.
- `healthcare_disclosed_before_interview` — DC: existence of healthcare benefits disclosed before first interview.
- `external_posting_date` — IL: first external publication date, YYYY-MM-DD. Used for the 14-calendar-day clock.
- `internal_notice_date` — IL: date the opportunity was communicated to employees.
- `include_source_links` — Expand each tracked jurisdiction with an official source URL.
- `source_job` *(required)* — Canonical ATS job object (locations, pay range, benefits, deadline, and optional syndicated board copies).
- `expected_channels` — Destination list from one ATS publish job. Match one authorized copy per channel, job_id, revision and observed_on.
- `published_variants` — Omit for a source-only screen. [] means no channel copies received and needs review.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/us-job-posting-compliance \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"as_of_date":"2026-12-20","job_title":"Senior Backend Engineer (Remote US)","target_jurisdictions":["CA","CO","NY","WA","DE"],"is_remote":true,"remote_eligible_states":["CA","CO","NY","WA","DE"],"reports_to_office_state":"CA","employer_headcount_total":120,"employer_headcount_by_state":{"CA":35,"CO":4,"NY":18,"WA":12,"DE":2},"source_job":{"pay_min":180000,"pay_max":225000,"pay_period":"annual","pay_basis":"base_only","has_benefits_summary":true,"has_application_deadline":true,"has_job_description":true,"canonical_url":"https://careers.example.com/jobs/senior-backend-engineer-4821"},"published_variants":[{"channel":"greenhouse_api","pay_min":null,"pay_max":null,"has_benefits_summary":false,"has_application_deadline":true,"has_job_description":true,"url":"https://boards.greenhouse.io/example/jobs/4821"},{"channel":"linkedin","pay_min":180000,"pay_max":260000,"pay_basis":"ote_combined","has_benefits_summary":true,"has_application_deadline":true,"has_job_description":true,"url":"https://www.linkedin.com/jobs/search/"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/us-job-posting-compliance
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/us-job-posting-compliance.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-job-posting-compliance
