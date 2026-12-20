---
name: unitcostlab-us-job-posting-compliance
description: "US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate — Audit US job postings against 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE eff. 2027-09-26, CT/NV/RI stages) and detect salary-range drift between your ATS and syndicated boards. Use when employers or HR/ATS agents validate Greenhouse pay_input_ranges, Ashby salary components, benefits/deadline disclosures, or board copy before publishing. Returns BLOCK/REVIEW/PASS release gate, exact field paths, and statutory citations. To verify whether a third-party job listing is live on a company’s official ATS or hides remote geo limits, use verify_job_board_listing. No URL fetching or legal certification. ($0.12/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/us-job-posting-compliance
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: compliance-legal
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/us-job-posting-compliance
  openapi_url: https://api.unitcostlab.com/openapi/us-job-posting-compliance.json
---

# US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate

Audit US job postings against 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE eff. 2027-09-26, CT/NV/RI stages) and detect salary-range drift between your ATS and syndicated boards. Use when employers or HR/ATS agents validate Greenhouse pay_input_ranges, Ashby salary components, benefits/deadline disclosures, or board copy before publishing. Returns BLOCK/REVIEW/PASS release gate, exact field paths, and statutory citations. To verify whether a third-party job listing is live on a company’s official ATS or hides remote geo limits, use verify_job_board_listing. No URL fetching or legal certification.

- **Audience**: ATS workflows, HR ops teams & multi-state job-board syndication agents
- **Domain**: HR & Recruiting Compliance
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms deterministic
- **Live Tool Page**: https://api.unitcostlab.com/tools/us-job-posting-compliance
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/us-job-posting-compliance.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-job-posting-compliance": {
      "url": "https://api.unitcostlab.com/mcp/us-job-posting-compliance",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_us_job_posting_compliance`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-job-posting-compliance`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/us-job-posting-compliance" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"as_of_date":"2026-12-20","job_title":"Senior Backend Engineer (Remote US)","target_jurisdictions":["CA","CO","NY","WA","DE"],"is_remote":true,"remote_eligible_states":["CA","CO","NY","WA","DE"],"reports_to_office_state":"CA","employer_headcount_total":120,"employer_headcount_by_state":{"CA":35,"CO":4,"NY":18,"WA":12,"DE":2},"source_job":{"pay_min":180000,"pay_max":225000,"pay_period":"annual","pay_basis":"base_only","has_benefits_summary":true,"has_application_deadline":true,"has_job_description":true,"canonical_url":"https://careers.example.com/jobs/senior-backend-engineer-4821"},"published_variants":[{"channel":"greenhouse_api","pay_min":null,"pay_max":null,"has_benefits_summary":false,"has_application_deadline":true,"has_job_description":true,"url":"https://boards.greenhouse.io/example/jobs/4821"},{"channel":"linkedin","pay_min":180000,"pay_max":260000,"pay_basis":"ote_combined","has_benefits_summary":true,"has_application_deadline":true,"has_job_description":true,"url":"https://www.linkedin.com/jobs/search/"}]}'
```

### Example Input JSON

```json
{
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
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
