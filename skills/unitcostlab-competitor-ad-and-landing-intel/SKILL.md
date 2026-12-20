---
name: unitcostlab-competitor-ad-and-landing-intel
description: "Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking winning creative hooks, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Fuses live Meta/Google/TikTok ad libraries with landing-page drift QA into one scaling & mismatch verdict. $0.20/call ($0 on errors). Does not guess live ads; $0 HTTP 503 if all ad feeds fail."
homepage: https://api.unitcostlab.com/recipes/competitor-ad-and-landing-intel
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel
  openapi_url: https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json
---

# Competitor Ads & Landing Audit

Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking winning creative hooks, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Fuses live Meta/Google/TikTok ad libraries with landing-page drift QA into one scaling & mismatch verdict. $0.20/call ($0 on errors). Does not guess live ads; $0 HTTP 503 if all ad feeds fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `audit_competitor_ads_and_landing` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel) or send `POST https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/competitor-ad-and-landing-intel.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "brand_or_domain": "ridge.com",
  "country": "US",
  "platforms": [
    "meta",
    "google"
  ],
  "verify_landing_pages": true
}
```
