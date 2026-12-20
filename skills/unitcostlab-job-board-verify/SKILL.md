---
name: unitcostlab-job-board-verify
description: "Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately."
homepage: https://api.unitcostlab.com/tools/job-board-verify
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.06"
  mcp_url: https://api.unitcostlab.com/mcp/job-board-verify
  openapi_url: https://api.unitcostlab.com/openapi/job-board-verify.json
---

# Job ATS Verify

Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `verify_job_board_listing` with [Streamable HTTP](https://api.unitcostlab.com/mcp/job-board-verify) or send `POST https://api.unitcostlab.com/v1/job-board-verify`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/job-board-verify.md) · [OpenAPI](https://api.unitcostlab.com/openapi/job-board-verify.json) · [Pricing](https://api.unitcostlab.com/pricing)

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
