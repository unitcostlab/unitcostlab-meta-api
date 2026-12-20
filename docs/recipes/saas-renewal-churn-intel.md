# R07 SaaS Renewal

[Catalog](../tools/) · [Home](../../README.md)

Use before a SaaS contract renewal to assess churn signals, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 reputation, Similarweb traffic, LinkedIn hiring, vendor status and optional Reddit evidence to suggest renewal terms. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

**Verified call**. Reddit evidence is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel) · `saas_renewal_churn_intel`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json) · [MCP setup](../../mcp-servers/saas-renewal-churn-intel/README.md) · [Agent skill](../../skills/unitcostlab-saas-renewal-churn-intel/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `domain` | string | yes | minLength 3, maxLength 180 | Public SaaS vendor domain only, e.g. slack.com. Used for pricing, traffic and vendor identity checks. |
| `g2_slug` | string | conditional or optional | — | Optional G2 product slug if it differs from the domain brand. The vendor must still match. |

## Example request body

```json
{
  "domain": "slack.com"
}
```
