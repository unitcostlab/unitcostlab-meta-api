# R06 App Release Review Triage

[Catalog](../tools/) · [Home](../../README.md)

Use when App Store ratings drop after an iOS update or users report crashes and billing issues. Supply numeric Apple app_id and optionally google_play_id for Android. Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store. $0.15/call ($0 on errors). Review samples only. No crash telemetry or causal diagnosis.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/app-release-review-triage`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/app-release-review-triage) · `app_release_review_triage`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json) · [MCP setup](../../mcp-servers/app-release-review-triage/README.md) · [Agent skill](../../skills/unitcostlab-app-release-review-triage/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/app-release-review-triage.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `app_id` | string | yes | — | Numeric Apple App Store ID as a string, e.g. 570060128. Required even for a cross-store comparison. |
| `country` | string | conditional or optional | default "us" | Two-letter ISO storefront country for both stores, e.g. us or gb. Defaults to us. |
| `google_play_id` | string | conditional or optional | maxLength 180 | Optional matching Android package ID, e.g. com.duolingo. Omit for Apple only. Never inferred from an iOS ID. |

## Example request body

```json
{
  "app_id": "570060128",
  "country": "us",
  "google_play_id": "com.duolingo"
}
```
