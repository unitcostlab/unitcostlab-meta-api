---
name: unitcostlab-hiring-funding-velocity
description: "Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales when available. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round. SEC Form D records are optional and may be unavailable."
homepage: https://api.unitcostlab.com/recipes/hiring-funding-velocity
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity
  openapi_url: https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json
---

# Hiring & Funding

Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales when available. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

**Verified call**. SEC Form D records are optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `hiring_funding_velocity` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity) or send `POST https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/hiring-funding-velocity.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "domain": "cloudflare.com"
}
```
