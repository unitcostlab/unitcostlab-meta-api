---
name: unitcostlab-app-market-review-triage
description: "Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry."
homepage: https://api.unitcostlab.com/tools/app-market-review-triage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/app-market-review-triage
  openapi_url: https://api.unitcostlab.com/openapi/app-market-review-triage.json
---

# App Reviews

Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `app_market_review_triage` with [Streamable HTTP](https://api.unitcostlab.com/mcp/app-market-review-triage) or send `POST https://api.unitcostlab.com/v1/app-market-review-triage`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/app-market-review-triage.md) · [OpenAPI](https://api.unitcostlab.com/openapi/app-market-review-triage.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "app_id": "design-notes",
  "stores": [
    {
      "platform": "ios",
      "country": "US",
      "version": "3.2",
      "reviews": [
        {
          "id": "us-0",
          "version": "3.2",
          "rating": 5,
          "body": "Works"
        }
      ]
    }
  ]
}
```
