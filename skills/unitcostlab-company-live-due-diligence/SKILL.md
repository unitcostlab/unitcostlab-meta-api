---
name: unitcostlab-company-live-due-diligence
description: "Use when vetting a B2B supplier or company before wiring/onboarding: headcount, hiring, web traffic, customs trade, domain age, and sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses live LinkedIn, Similarweb, Tendata customs, DNS/RDAP & DHS/OFAC lists into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Does not guess live data or approve wires; $0 HTTP 503 if feeds fail."
homepage: https://api.unitcostlab.com/recipes/company-live-due-diligence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json
---

# Company Due Diligence

Use when vetting a B2B supplier or company before wiring/onboarding: headcount, hiring, web traffic, customs trade, domain age, and sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses live LinkedIn, Similarweb, Tendata customs, DNS/RDAP & DHS/OFAC lists into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Does not guess live data or approve wires; $0 HTTP 503 if feeds fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `audit_company_live_due_diligence` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence) or send `POST https://api.unitcostlab.com/v1/recipes/company-live-due-diligence`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/company-live-due-diligence.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "country": "US",
  "include_trade_signals": true
}
```
