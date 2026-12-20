# Async Monitor #4: Competitor ad angles and brand search

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `competitor-ad-angle-tracker`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Price:** `8 credits` (`$0.08` per preview or first claim of each report version; repeat claims cost `$0.00`)  
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** Creative strategists and brand search teams  
> **Input Policy:** Authorized, de-identified caller-supplied snapshots only

[Free sample report](https://api.unitcostlab.com/monitors/competitor-ad-angle-tracker) · [Monitor OpenAPI](https://api.unitcostlab.com/monitors/competitor-ad-angle-tracker/openapi.json) · [Workflows](../../ops/monitor-distribution/README.md)

**Streamable HTTP MCP** `https://api.unitcostlab.com/mcp/monitors/competitor-ad-angle-tracker`

Anonymous tool discovery is free. This endpoint exposes `analyze_competitor_ad_angle_tracker` and seven job tools. [See the MCP guide](../monitor-mcp.md) for authorization, pricing and retries.

## Overview

Compare the last two complete ad inventories by claim and distinct asset (creative, video, then ad ID). Audit linked objections or rank recurring sponsored search results after partner exclusions.

Unlike synchronous single-shot endpoints (`#1–#38`), asynchronous monitors evaluate multi-day or multi-snapshot series over time, store versioned diff reports (`all_updates` or `changes_only`), accept incremental sample uploads (`POST /v1/monitors/jobs/:jobId/samples`), and let callers claim each report version on demand.

## Supported Scenarios (2 Built-In Presets)

- **B016** — Which angles changed and which comments can be linked?
- **B091** — Which non-owned domains recurred after excluding authorized partners?

## Snapshot Input Schema

### Mode `creative`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"creative"`) | **Yes** | — | — |
| `platform` | enum (`meta`, `google`) | **Yes** | — | — |
| `advertiser_id` | string | **Yes** | — | — |
| `region` | string | **Yes** | — | — |
| `samples` | array<object ({ observed_at, scope_id, complete, truncated, ads, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `complete`, `truncated`, `ads`, `comments`. |

### Mode `brand_search`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"brand_search"`) | **Yes** | — | — |
| `keyword` | string | **Yes** | minLen: `1`, maxLen: `64` | — |
| `region` | string | **Yes** | — | — |
| `owned_domains` | array<string> | **Yes** | minItems: `1`, maxItems: `16` | — |
| `authorized_domains` | array<string> | No | default: `[]`, maxItems: `32` | — |
| `authorized_advertiser_ids` | array<string> | No | default: `[]`, maxItems: `32` | — |
| `samples` | array<object ({ observed_at, scope_id, complete, truncated, results })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `complete`, `truncated`, `results`. |

### Mode `archive`

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `mode` | const (`"archive"`) | **Yes** | — | — |
| `platform` | const (`"meta"`) | **Yes** | — | — |
| `advertiser_id` | string | **Yes** | — | — |
| `region` | string | **Yes** | — | — |
| `window_days` | integer | **Yes** | min: `1`, max: `30` | — |
| `pilot` | object ({ sku, region, commit_at, currency, spend_minor, ... }) | No | — | Optional single-SKU calendar-day delivery test. Check this draft before reserving spend. |
| `samples` | array<object ({ observed_at, scope_id, page_id, region, since, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `page_id`, `region`, `since`, `until`, `complete`, `total`. |

## Workflow & Usage Examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "competitor-ad-angle-tracker",
  "input": {
    "mode": "creative",
    "platform": "meta",
    "advertiser_id": "page-7",
    "region": "US",
    "samples": [
      {
        "observed_at": "2026-05-01T12:00:00Z",
        "complete": true,
        "comments": [],
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v1",
            "angles": [
              "free shipping"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-04T12:00:00Z",
        "complete": false,
        "ads": [],
        "comments": []
      },
      {
        "observed_at": "2026-05-08T12:00:00Z",
        "complete": true,
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v2",
            "angles": [
              "two-day delivery"
            ]
          },
          {
            "ad_id": "b",
            "status": "active",
            "landing_url": "https://shop.example/kit",
            "angles": [
              "bundle"
            ]
          }
        ],
        "comments": [
          {
            "comment_id": "c1",
            "video_id": "v2",
            "objection": "late arrival"
          },
          {
            "comment_id": "c2",
            "video_id": "unrelated",
            "objection": "size"
          }
        ]
      }
    ]
  }
}'
```

### 2. Create a Stateful Monitor Job (`POST /v1/monitors/jobs`)

Creates a persistent monitor job with an explicit `max_credits` hard ceiling (`1–1,000` credits) and `report_mode` (`changes_only` or `all_updates`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/jobs" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "competitor-ad-angle-tracker",
  "input": {
    "mode": "creative",
    "platform": "meta",
    "advertiser_id": "page-7",
    "region": "US",
    "samples": [
      {
        "observed_at": "2026-05-01T12:00:00Z",
        "complete": true,
        "comments": [],
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v1",
            "angles": [
              "free shipping"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-04T12:00:00Z",
        "complete": false,
        "ads": [],
        "comments": []
      },
      {
        "observed_at": "2026-05-08T12:00:00Z",
        "complete": true,
        "ads": [
          {
            "ad_id": "a",
            "status": "active",
            "video_id": "v2",
            "angles": [
              "two-day delivery"
            ]
          },
          {
            "ad_id": "b",
            "status": "active",
            "landing_url": "https://shop.example/kit",
            "angles": [
              "bundle"
            ]
          }
        ],
        "comments": [
          {
            "comment_id": "c1",
            "video_id": "v2",
            "objection": "late arrival"
          },
          {
            "comment_id": "c2",
            "video_id": "unrelated",
            "objection": "size"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 80
}'
```

### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

## Limits & Billing Contract

- **Per Preview / First Report Claim:** `8 credits` (`$0.08`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

## Other Asynchronous Monitors

- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
