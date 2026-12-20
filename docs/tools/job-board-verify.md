# #14 Job ATS Verify

[Catalog](../tools/) · [Home](../../README.md)

Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/job-board-verify`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/job-board-verify) · `verify_job_board_listing`
- [OpenAPI](https://api.unitcostlab.com/openapi/job-board-verify.json) · [MCP setup](../../mcp-servers/job-board-verify/README.md) · [Agent skill](../../skills/unitcostlab-job-board-verify/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/job-board-verify.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `greenhouse` | object | conditional or optional | — | Greenhouse jobs and optional detail. Deadline from exposed metadata, valid_through, application_deadline or same-capture official_page_html JobPosting. |
| `placement` | object | conditional or optional | — | Greenhouse [start,end) targeting. Equal budget per region and time. Use snapshots or ats_provider=greenhouse with board token and public job ID for live checks. |
| `company_name` | string | conditional or optional | minLength 1, maxLength 160 | Employer. May be omitted for live Greenhouse placement. |
| `claimed_title` | string | conditional or optional | minLength 1, maxLength 200 | Listing title. May be omitted for live Greenhouse placement. |
| `claimed_location` | string | conditional or optional | maxLength 200 | Location text shown on the third-party listing. |
| `claimed_remote_scope` | string | conditional or optional | default "unknown", enum ["unknown", "onsite", "hybrid", "remote_country", "remote_worldwide"] | Remote eligibility claimed by the listing/board. |
| `claimed_apply_url` | string | conditional or optional | format "uri", maxLength 600 | Third-party or claimed application URL to cross-check against the official ATS posting link. |
| `claimed_job_id` | string | conditional or optional | minLength 1, maxLength 120 | Official posting ID. A different ID cannot be rescued by a similar title. |
| `applicant_country` | string | conditional or optional | — | Two-letter country of intended work, e.g. US or GB. No name or address. |
| `applicant_us_state` | string | conditional or optional | — | Two-letter US work state. Implies US when applicant_country is absent. |
| `as_of_date` | string | conditional or optional | — | UTC assessment date for offline evidence only. Same-day timestamp deadlines need an exact time. |
| `listing_excerpt` | string | conditional or optional | maxLength 12000 | Optional listing description excerpt from job board. |
| `ats_provider` | string | conditional or optional | default "auto", enum ["auto", "greenhouse", "lever", "ashby", "smartrecruiters", "careers_page"] | Official ATS source type for live verification: greenhouse, lever, ashby, smartrecruiters, careers_page, or auto. |
| `ats_board_token` | string | conditional or optional | — | Official public ATS slug/token (e.g., Greenhouse/Lever/Ashby/SmartRecruiters board token). |
| `company_careers_url` | string | conditional or optional | format "uri", maxLength 500 | Public company careers or official job posting URL (SSRF-guarded; parses JobPosting JSON-LD). |
| `official_jobs_snapshot` | array | conditional or optional | maxItems 100 | Optional offline snapshot of official company open roles (runs deterministically with zero network I/O). |
| `previous_board` | object | conditional or optional | — | Compare two official snapshots by posting ID and report observed changes in location, not hiring counts. |
| `official_page_html` | string | conditional or optional | minLength 20, maxLength 120000 | Optional offline HTML of an official company careers/job page. |
| `official_board_complete` | boolean | conditional or optional | default false | Set true only for a complete official_jobs_snapshot, including a confirmed empty board. A single HTML page never proves absence. |
| `include_live_lookup` | boolean | conditional or optional | default true | Allow live public ATS / careers page fetch when ats_board_token or company_careers_url is supplied. |

## Example request body

```json
{
  "as_of_date": "2026-12-19",
  "company_name": "Northstar Data Systems",
  "claimed_title": "Senior Backend Engineer",
  "claimed_job_id": "gh-78412",
  "applicant_us_state": "CO",
  "claimed_location": "Remote (Worldwide)",
  "claimed_remote_scope": "remote_worldwide",
  "official_board_complete": true,
  "official_jobs_snapshot": [
    {
      "job_id": "gh-78412",
      "title": "Senior Backend Engineer",
      "location": "Remote - US Only (CA, WA, NY)",
      "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78412",
      "description_text": "This role is remote within the United States only (eligible states: CA, WA, NY; excluding CO). Candidates must hold active US work authorization and overlap EST/PST core hours.",
      "updated_at": "2026-12-15"
    },
    {
      "job_id": "gh-78490",
      "title": "Product Designer",
      "location": "Hybrid - Austin, TX (3 days/week)",
      "apply_url": "https://boards.greenhouse.io/northstardata/jobs/78490",
      "updated_at": "2026-12-12"
    }
  ]
}
```
