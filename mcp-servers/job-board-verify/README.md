# UnitCostLab — Job Listing Official ATS & Remote Geo-Limit Verifier (Remote MCP Server)

Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately.

Verify job listings vs Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits ($0.06/call).

- **MCP Tool Name**: `verify_job_board_listing`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/job-board-verify`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/job-board-verify`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/job-board-verify.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/job-board-verify`
- **Category**: Compliance, Identity & Public Alerts (`Recruiting Verification & Remote Eligibility`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-job-board-verify": {
      "url": "https://api.unitcostlab.com/mcp/job-board-verify",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `greenhouse` — Greenhouse jobs and optional detail. Deadline from exposed metadata, valid_through, application_deadline or same-capture official_page_html JobPosting.
- `placement` — Greenhouse [start,end) targeting. Equal budget per region and time. Use snapshots or ats_provider=greenhouse with board token and public job ID for live checks.
- `company_name` — Employer. May be omitted for live Greenhouse placement.
- `claimed_title` — Listing title. May be omitted for live Greenhouse placement.
- `claimed_location` — Location text shown on the third-party listing.
- `claimed_remote_scope` — Remote eligibility claimed by the listing/board.
- `claimed_apply_url` — Third-party or claimed application URL to cross-check against the official ATS posting link.
- `claimed_job_id` — Official posting ID. A different ID cannot be rescued by a similar title.
- `applicant_country` — Two-letter country of intended work, e.g. US or GB. No name or address.
- `applicant_us_state` — Two-letter US work state. Implies US when applicant_country is absent.
- `as_of_date` — UTC assessment date for offline evidence only. Same-day timestamp deadlines need an exact time.
- `listing_excerpt` — Optional listing description excerpt from job board.
- `ats_provider` — Official ATS source type for live verification: greenhouse, lever, ashby, smartrecruiters, careers_page, or auto.
- `ats_board_token` — Official public ATS slug/token (e.g., Greenhouse/Lever/Ashby/SmartRecruiters board token).
- `company_careers_url` — Public company careers or official job posting URL (SSRF-guarded; parses JobPosting JSON-LD).
- `official_jobs_snapshot` — Optional offline snapshot of official company open roles (runs deterministically with zero network I/O).
- `previous_board` — Compare two official snapshots by posting ID and report observed changes in location, not hiring counts.
- `official_page_html` — Optional offline HTML of an official company careers/job page.
- `official_board_complete` — Set true only for a complete official_jobs_snapshot, including a confirmed empty board. A single HTML page never proves absence.
- `include_live_lookup` — Allow live public ATS / careers page fetch when ats_board_token or company_careers_url is supplied.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/job-board-verify \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"as_of_date":"2026-12-19","company_name":"Northstar Data Systems","claimed_title":"Senior Backend Engineer","claimed_job_id":"gh-78412","applicant_us_state":"CO","claimed_location":"Remote (Worldwide)","claimed_remote_scope":"remote_worldwide","official_board_complete":true,"official_jobs_snapshot":[{"job_id":"gh-78412","title":"Senior Backend Engineer","location":"Remote - US Only (CA, WA, NY)","apply_url":"https://boards.greenhouse.io/northstardata/jobs/78412","description_text":"This role is remote within the United States only (eligible states: CA, WA, NY; excluding CO). Candidates must hold active US work authorization and overlap EST/PST core hours.","updated_at":"2026-12-15"},{"job_id":"gh-78490","title":"Product Designer","location":"Hybrid - Austin, TX (3 days/week)","apply_url":"https://boards.greenhouse.io/northstardata/jobs/78490","updated_at":"2026-12-12"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/job-board-verify
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/job-board-verify.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-job-board-verify
