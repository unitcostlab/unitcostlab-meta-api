# R02 Company Due Diligence

[Catalog](../tools/) · [Home](../../README.md)

Use when vetting a B2B supplier or company before wiring/onboarding: headcount, hiring, web traffic, customs trade, domain age, and sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses live LinkedIn, Similarweb, Tendata customs, DNS/RDAP & DHS/OFAC lists into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Does not guess live data or approve wires; $0 HTTP 503 if feeds fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/company-live-due-diligence`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence) · `audit_company_live_due_diligence`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json) · [MCP setup](../../mcp-servers/company-live-due-diligence/README.md) · [Agent skill](../../skills/unitcostlab-company-live-due-diligence/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `domain` | string | conditional or optional | minLength 3, maxLength 180 | Public company website domain to audit (e.g. cloudflare.com). Provide domain and/or company_name. |
| `company_name` | string | conditional or optional | minLength 2, maxLength 160 | Legal or trade name of the supplier/counterparty to verify across LinkedIn, sanctions & trade logs. |
| `country` | string | conditional or optional | — | Optional 2-letter ISO country code (e.g. CN, US, DE) for context and trade lookup. |
| `include_trade_signals` | boolean | conditional or optional | default true | Set true to probe zero-cost Tendata customs importer/exporter count when company_name is given. |

## Example request body

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "country": "US",
  "include_trade_signals": true
}
```
