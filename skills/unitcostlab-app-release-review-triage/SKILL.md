---
name: unitcostlab-app-release-review-triage
description: "Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis."
homepage: https://api.unitcostlab.com/recipes/app-release-review-triage
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.15"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/app-release-review-triage
  openapi_url: https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json
---

# App Release Review Triage

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `app_release_review_triage` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/app-release-review-triage) or send `POST https://api.unitcostlab.com/v1/recipes/app-release-review-triage`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/app-release-review-triage.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "app_id": "570060128",
  "country": "us",
  "google_play_id": "com.duolingo"
}
```
