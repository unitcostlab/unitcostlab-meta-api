---
name: unitcostlab-entity-domain-consistency
description: "Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization."
homepage: https://api.unitcostlab.com/tools/entity-domain-consistency
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.08"
  mcp_url: https://api.unitcostlab.com/mcp/entity-domain-consistency
  openapi_url: https://api.unitcostlab.com/openapi/entity-domain-consistency.json
---

# Entity Domain

Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `check_entity_domain_consistency` with [Streamable HTTP](https://api.unitcostlab.com/mcp/entity-domain-consistency) or send `POST https://api.unitcostlab.com/v1/entity-domain-consistency`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/entity-domain-consistency.md) · [OpenAPI](https://api.unitcostlab.com/openapi/entity-domain-consistency.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
  "website_domain": "brightcore-precision.com",
  "contact_email": "sales.brightcore@gmail.com",
  "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
  "claimed_country": "CN",
  "claimed_founded_year": 2009,
  "include_live_checks": false,
  "include_website_probe": false
}
```
