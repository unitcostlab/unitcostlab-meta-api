---
name: unitcostlab-amazon-asin-profit-compliance
description: "Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Fuses live Amazon product/offers/reviews with USITC tariffs, FBA cliffs & compliance into a GO/NEGOTIATE/HOLD verdict. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage."
homepage: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance
  openapi_url: https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json
---

# ASIN Profit & Compliance

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Fuses live Amazon product/offers/reviews with USITC tariffs, FBA cliffs & compliance into a GO/NEGOTIATE/HOLD verdict. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `analyze_amazon_asin_profit_compliance` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance) or send `POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/amazon-asin-profit-compliance.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "asin": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25,
  "include_reviews": false
}
```
