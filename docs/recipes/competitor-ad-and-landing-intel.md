# R03 Competitor Ads & Landing Audit

[Catalog](../tools/) · [Home](../../README.md)

Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking winning creative hooks, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Fuses live Meta/Google/TikTok ad libraries with landing-page drift QA into one scaling & mismatch verdict. $0.20/call ($0 on errors). Does not guess live ads; $0 HTTP 503 if all ad feeds fail.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel) · `audit_competitor_ads_and_landing`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json) · [MCP setup](../../mcp-servers/competitor-ad-and-landing-intel/README.md) · [Agent skill](../../skills/unitcostlab-competitor-ad-and-landing-intel/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `brand_or_domain` | string | yes | minLength 2, maxLength 120 | Competitor brand name or public domain to audit across live ad libraries (e.g. "ridge.com" or "Ridge Wallet"). |
| `country` | string | conditional or optional | default "US" | Two-letter ISO country code for live ad library filtering (default: US). |
| `platforms` | array | conditional or optional | minItems 1, maxItems 3, default ["meta", "google"] | Ad libraries to query in parallel via Monid: meta, google, and/or tiktok (default: ["meta", "google"]). |
| `verify_landing_pages` | boolean | conditional or optional | default true | Set true to fetch up to 2 unique public ad landing pages and audit live price, stock, and promo drift. |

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
