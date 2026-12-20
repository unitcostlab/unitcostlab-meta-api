# #26 App Reviews

[Catalog](../tools/) · [Home](../../README.md)

Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/app-market-review-triage`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/app-market-review-triage) · `app_market_review_triage`
- [OpenAPI](https://api.unitcostlab.com/openapi/app-market-review-triage.json) · [MCP setup](../../mcp-servers/app-market-review-triage/README.md) · [Agent skill](../../skills/unitcostlab-app-market-review-triage/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/app-market-review-triage.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `app_id` | string | yes | minLength 1, maxLength 128 | App Store numeric/bundle ID or Google Play package name being triaged. |
| `stores` | array | conditional or optional | maxItems 2, default [] | Array of store review batches grouped by platform (ios/android), country/region, and app version. |
| `min_reviews` | integer | conditional or optional | minimum 5, maximum 250, default 15 | Minimum review volume per version/region bucket before triggering a triage alert. |
| `review_feed` | string | conditional or optional | enum ["apple", "monid"] | For live_ios_reviews only. Apple RSS by default. Explicit monid uses the configured connector for reviews and Apple Lookup for versions. No silent fallback. |
| `live_ios_reviews` | array | conditional or optional | minItems 1, maxItems 2 | Fetch Apple Lookup and the newest RSS page for one or two ISO country codes such as ["US"]. Numeric app_id. Omit stores, rollout and verify_ios_versions. |
| `rollout` | object | conditional or optional | — | Instead of stores, check two territories on one iOS release. Use exports and window end within 24h. |
| `keywords` | array | conditional or optional | maxItems 25, default [] | Optional complaint terms such as crash or login. Live mode accepts up to five terms of 40 characters each. |
| `verify_ios_versions` | boolean | conditional or optional | default false | Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront. |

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
