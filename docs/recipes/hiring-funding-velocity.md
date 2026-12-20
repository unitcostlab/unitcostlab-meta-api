# R12 Hiring & Funding

[Catalog](../tools/) · [Home](../../README.md)

Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales when available. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

**Verified call**. SEC Form D records are optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity) · `hiring_funding_velocity`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json) · [MCP setup](../../mcp-servers/hiring-funding-velocity/README.md) · [Agent skill](../../skills/unitcostlab-hiring-funding-velocity/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `domain` | string | yes | minLength 3, maxLength 180 | Company website domain only, e.g. cloudflare.com. Used to verify the LinkedIn employer and locate its careers page. |
| `linkedin_slug` | string | conditional or optional | — | Optional public LinkedIn company slug if it differs from the first domain label. The website must match. |

## Example request body

```json
{
  "domain": "cloudflare.com"
}
```
