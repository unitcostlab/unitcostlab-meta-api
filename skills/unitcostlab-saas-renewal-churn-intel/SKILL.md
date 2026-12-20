---
name: unitcostlab-saas-renewal-churn-intel
description: "Use before a SaaS contract renewal to assess churn signals, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 reputation, Similarweb traffic, LinkedIn hiring, vendor status and optional Reddit evidence to suggest renewal terms. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance. Reddit evidence is optional and may be unavailable."
homepage: https://api.unitcostlab.com/recipes/saas-renewal-churn-intel
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel
  openapi_url: https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json
---

# SaaS Renewal

Use before a SaaS contract renewal to assess churn signals, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 reputation, Similarweb traffic, LinkedIn hiring, vendor status and optional Reddit evidence to suggest renewal terms. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

**Verified call**. Reddit evidence is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `saas_renewal_churn_intel` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel) or send `POST https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/saas-renewal-churn-intel.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "domain": "slack.com"
}
```
