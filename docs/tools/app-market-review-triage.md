# #26 App release review triage by region and platform

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/app-market-review-triage) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/app-market-review-triage.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fapp-market-review-triage/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/app-market-review-triage`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/app-market-review-triage` (`app_market_review_triage`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/app-market-review-triage` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Mobile releases  
> **Target Audience:** Mobile QA and app store teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before expanding a phased iOS App Store or Google Play rollout to triage version/region 1-star complaints with App Store Connect exports and crashed-session counts. Supply app_id and store review batches (plus optional rollout/crash exports and keywords). Returns release-specific regression buckets and rollout hold signals before bad builds hit 100%. $0.05/call ($0 on errors). Reviews alone never authorize rollout expansion without telemetry.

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
| `rollout` | object ({ captured_at, territories, max_excess_bps, advance, versions, ... }) | No | — | Instead of stores, check two territories on one iOS release. Use exports and window end within 24h. |
| `keywords` | array<string> | No | default: `[]`, maxItems: `25` | Optional symptom or feature keywords (e.g., crash, login, payment) to bucket complaints. |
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
      "version": "3.2",
      "country": "US",
      "release_id": "R7",
      "features": [
        "sync",
        "offline"
      ],
      "reviews": [
        {
          "id": "us-0",
          "version": "3.2",
          "rating": 5,
          "body": "Works"
        },
        {
          "id": "us-1",
          "version": "3.2",
          "rating": 4,
          "body": "Works"
        },
        {
          "id": "us-2",
          "version": "3.2",
          "rating": 3,
          "body": "Works"
        },
        {
          "id": "us-3",
          "version": "3.2",
          "rating": 1,
          "body": "Sync crash"
        },
        {
          "id": "us-4",
          "version": "3.2",
          "rating": 5,
          "body": "Works"
        }
      ]
    },
    {
      "platform": "ios",
      "version": "3.2",
      "country": "JP",
      "release_id": "R7",
      "features": [
        "sync",
        "offline"
      ],
      "reviews": [
        {
          "id": "jp-0",
          "version": "3.2",
          "rating": 2,
          "body": "Sync"
        },
        {
          "id": "jp-1",
          "version": "3.2",
          "rating": 2,
          "body": "Sync"
        },
        {
          "id": "jp-2",
          "version": "3.2",
          "rating": 2,
          "body": "Sync"
        },
        {
          "id": "jp-3",
          "version": "3.2",
          "rating": 5,
          "body": "Sync"
        },
        {
          "id": "jp-4",
          "version": "3.2",
          "rating": 5,
          "body": "Sync"
        }
      ]
    }
  ],
  "min_reviews": 5
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/app-market-review-triage` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/app-market-review-triage` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `app_market_review_triage`:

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
          "version": "3.2",
          "country": "US",
          "release_id": "R7",
          "features": [
            "sync",
            "offline"
          ],
          "reviews": [
            {
              "id": "us-0",
              "version": "3.2",
              "rating": 5,
              "body": "Works"
            },
            {
              "id": "us-1",
              "version": "3.2",
              "rating": 4,
              "body": "Works"
            },
            {
              "id": "us-2",
              "version": "3.2",
              "rating": 3,
              "body": "Works"
            },
            {
              "id": "us-3",
              "version": "3.2",
              "rating": 1,
              "body": "Sync crash"
            },
            {
              "id": "us-4",
              "version": "3.2",
              "rating": 5,
              "body": "Works"
            }
          ]
        },
        {
          "platform": "ios",
          "version": "3.2",
          "country": "JP",
          "release_id": "R7",
          "features": [
            "sync",
            "offline"
          ],
          "reviews": [
            {
              "id": "jp-0",
              "version": "3.2",
              "rating": 2,
              "body": "Sync"
            },
            {
              "id": "jp-1",
              "version": "3.2",
              "rating": 2,
              "body": "Sync"
            },
            {
              "id": "jp-2",
              "version": "3.2",
              "rating": 2,
              "body": "Sync"
            },
            {
              "id": "jp-3",
              "version": "3.2",
              "rating": 5,
              "body": "Sync"
            },
            {
              "id": "jp-4",
              "version": "3.2",
              "rating": 5,
              "body": "Sync"
            }
          ]
        }
      ],
      "min_reviews": 5
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/app-market-review-triage` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Prioritize a same-version regional regression](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/prioritize-a-same-version-regional-regression) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
