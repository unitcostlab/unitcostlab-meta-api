# #14 Job Listing Official ATS & Remote Geo-Limit Verifier

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/job-board-verify) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/job-board-verify.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fjob-board-verify/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/job-board-verify`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/job-board-verify` (`verify_job_board_listing`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/job-board-verify` (`v1.6.1`, `status: active`)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Recruiting Verification & Remote Eligibility  
> **Target Audience:** Job aggregators, career agents, recruiting ops & market researchers  
> **Latency Target:** <25ms offline / <4s live Greenhouse/Lever/Ashby · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits. Supply official ATS board/company details, claimed title/ID, and optional applicant location. Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link. $0.06/call ($0 on errors). Partial sources cannot prove absence; verify board ownership separately.

**Tags:** `job-verification` `ghost-jobs` `job-scam-check` `ats` `greenhouse` `lever` `ashby` `smartrecruiters` `careers-page` `remote-work` `remote-eligibility` `recruiting`

## Supported Scenarios (5 Built-In Presets)

- **Verify Third-Party Job Listing & Hidden Remote State Limits ($0.06)** — Cross-check a Worldwide Remote board claim against official ATS posting data restricting to CA/WA/NY with US work authorization.
- **Ghost-Job Official Board Absence Check Against Complete Snapshot** — Detect a stale or unconfirmed listing missing from a complete official open-roles board and surface closest open roles.
- **Match an official vacancy among identically named roles** — Use the exact requisition ID when two offices advertise the same role.
- **Check remote job state and time zone limits** — Compare a worldwide remote claim against the official US work states and required overlap.
- **Compare ATS locations across a verified board migration** — Reconcile confirmed reposts by ID before counting new postings and office moves. Partial boards withhold net counts.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `greenhouse` | object ({ board_json, detail_json, captured_at, as_of_at }) | No | — | Greenhouse jobs and optional detail. Deadline from exposed metadata, valid_through, application_deadline or same-capture official_page_html JobPosting. |
| `placement` | object ({ starts_at, ends_at, regions }) | No | — | Paid remote listing interval [start,end) and work regions. Requires Greenhouse evidence. |
| `company_name` | string | **Yes** | minLen: `1`, maxLen: `160` | Target hiring company name. |
| `claimed_title` | string | **Yes** | minLen: `1`, maxLen: `200` | Job title shown on third-party board or recruiter listing. |
| `claimed_location` | string | No | maxLen: `200` | Location text shown on the third-party listing. |
| `claimed_remote_scope` | enum (`unknown`, `onsite`, `hybrid`, `remote_country`, `remote_worldwide`) | No | default: `"unknown"` | Remote eligibility claimed by the listing/board. |
| `claimed_apply_url` | string | No | maxLen: `600`, format: `uri` | Third-party or claimed application URL to cross-check against the official ATS posting link. |
| `claimed_job_id` | string | No | minLen: `1`, maxLen: `120` | Official posting ID. A different ID cannot be rescued by a similar title. |
| `applicant_country` | string | No | — | Two-letter country of intended work, e.g. US or GB. No name or address. |
| `applicant_us_state` | string | No | — | Two-letter US work state. Implies US when applicant_country is absent. |
| `as_of_date` | string | No | — | UTC assessment date for offline evidence only. Same-day timestamp deadlines need an exact time. |
| `listing_excerpt` | string | No | maxLen: `12000` | Optional listing description excerpt from job board. |
| `ats_provider` | enum (`auto`, `greenhouse`, `lever`, `ashby`, `smartrecruiters`, `careers_page`) | No | default: `"auto"` | Official ATS source type for live verification: greenhouse, lever, ashby, smartrecruiters, careers_page, or auto. |
| `ats_board_token` | string | No | — | Official public ATS slug/token (e.g., Greenhouse/Lever/Ashby/SmartRecruiters board token). |
| `company_careers_url` | string | No | maxLen: `500`, format: `uri` | Public company careers or official job posting URL (SSRF-guarded; parses JobPosting JSON-LD). |
| `official_jobs_snapshot` | array<object ({ job_id, title, location, apply_url, department, ... })> | No | maxItems: `100` | Optional offline snapshot of official company open roles (runs deterministically with zero network I/O). |
| `previous_board` | object ({ same_employer_and_scope, complete, jobs, reissued }) | No | — | Compare two official snapshots by posting ID and report observed changes in location, not hiring counts. |
| `official_page_html` | string | No | minLen: `20`, maxLen: `120000` | Optional offline HTML of an official company careers/job page. |
| `official_board_complete` | boolean | No | default: `false` | Set true only for a complete official_jobs_snapshot, including a confirmed empty board. A single HTML page never proves absence. |
| `include_live_lookup` | boolean | No | default: `true` | Allow live public ATS / careers page fetch when ats_board_token or company_careers_url is supplied. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/job-board-verify" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/job-board-verify` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/job-board-verify` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `verify_job_board_listing`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "verify_job_board_listing",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/job-board-verify` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Third-Party Job Listing & Hidden Remote State Limits Audit](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/third-party-job-listing-hidden-remote-state-limits-audit) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
