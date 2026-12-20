# #26 App release review triage by region and platform

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/app-market-review-triage) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/app-market-review-triage.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fapp-market-review-triage/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/app-market-review-triage`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/app-market-review-triage` (`app_market_review_triage`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/app-market-review-triage` (check current listing)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Software, Mobile & Research · **Domain:** Mobile releases  
> **Target Audience:** Mobile QA and app store teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

## Overview

Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. Groups low ratings and customer complaints by market and app version, with counts and rates. $0.05/call ($0 on errors). One recent page per market. Rollout decisions require telemetry.

**Tags:** `app-store` `android` `reviews`

## Supported Scenarios (6 Built-In Presets)

- **Prioritize a same-version regional regression** — Compare US and Japan reviews on one iOS build.
- **Compare feature parity across mobile releases** — Use the release manifest to align different iOS and Android version numbers.
- **Check store keywords against negative reviews** — Find unresolved sync complaints in current US reviews.
- **Locate Android review pain by device** — Exclude resolved export issues before listing device classes.
- **Hold a feature comparison during a staged rollout** — Both stores show version 5.0. Check the release IDs before reporting a missing navigation feature or ranking platforms by low ratings.
- **Check sample size before prioritizing a regional crash** — Retain actionable crash reports but check whether the smaller region still has enough current reviews to justify a regional comparison.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `app_id` | string | **Yes** | minLen: `1`, maxLen: `128` | App Store numeric/bundle ID or Google Play package name being triaged. |
| `stores` | array<object ({ platform, country, version, release_id, features, ... })> | No | default: `[]`, maxItems: `2` | Array of store review batches grouped by platform (ios/android), country/region, and app version. |
| `min_reviews` | integer | No | default: `15`, min: `5`, max: `250` | Minimum review volume per version/region bucket before triggering a triage alert. |
| `review_feed` | enum (`apple`, `monid`) | No | — | For live_ios_reviews only. Apple RSS by default. Explicit monid uses the configured connector for reviews and Apple Lookup for versions. No silent fallback. |
| `live_ios_reviews` | array<string> | No | minItems: `1`, maxItems: `2` | Fetch Apple Lookup and the newest RSS page for one or two ISO country codes such as ["US"]. Numeric app_id. Omit stores, rollout and verify_ios_versions. |
| `rollout` | object ({ captured_at, territories, max_excess_bps, advance, versions, ... }) | No | — | Instead of stores, check two territories on one iOS release. Use exports and window end within 24h. |
| `keywords` | array<string> | No | default: `[]`, maxItems: `25` | Optional complaint terms such as crash or login. Live mode accepts up to five terms of 40 characters each. |
| `verify_ios_versions` | boolean | No | default: `false` | Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/app-market-review-triage" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/app-market-review-triage` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/app-market-review-triage` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `app_market_review_triage`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "app_market_review_triage",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/app-market-review-triage` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-devops-software-mcp](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Prioritize a same-version regional regression](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/prioritize-a-same-version-regional-regression) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Software, Mobile & Research

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
