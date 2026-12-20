# UnitCostLab — US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate (Remote MCP Server)

Audit US job postings against 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE eff. 2027-09-26, CT/NV/RI stages) and detect salary-range drift between your ATS and syndicated boards. Use when employers or HR/ATS agents validate Greenhouse pay_input_ranges, Ashby salary components, benefits/deadline disclosures, or board copy before publishing. Returns BLOCK/REVIEW/PASS release gate, exact field paths, and statutory citations. To verify whether a third-party job listing is live on a company’s official ATS or hides remote geo limits, use verify_job_board_listing. No URL fetching or legal certification.

- **MCP Tool Name**: `check_us_job_posting_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/us-job-posting-compliance`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/us-job-posting-compliance`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/us-job-posting-compliance.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-job-posting-compliance`
- **Category**: Compliance, HR & Ad QA (`HR & Recruiting Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-job-posting-compliance
