# UnitCostLab — Job Listing Official ATS & Remote Geo-Limit Verifier (Remote MCP Server)

Check a job against Greenhouse, Lever, Ashby, SmartRecruiters, JobPosting JSON-LD or an official snapshot. Resolve posting IDs, competing titles and deadlines. Compare applicant work country or US state with official remote, hybrid, authorization and timezone limits. Returns decision.action, match basis, geographic fit and a public application link when available. Verify employer ownership of the supplied board separately. Partial sources cannot prove absence. For US pay-disclosure rules use check_us_job_posting_compliance.

- **MCP Tool Name**: `verify_job_board_listing`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/job-board-verify`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/job-board-verify`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/job-board-verify.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/job-board-verify`
- **Category**: Compliance, HR & Ad QA (`Recruiting Verification & Remote Eligibility`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-job-board-verify
