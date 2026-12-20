# Async Monitor #4: Competitor ad angles and brand search

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `competitor-ad-angle-tracker`
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ${UNITCOSTLAB_API_KEY}`)
> **Target Audience:** Creative strategists and brand search teams

## Overview

Compare the last two complete ad inventories by claim and distinct asset (creative, video, then ad ID). Audit linked objections or rank recurring sponsored search results after partner exclusions.

## Scheduled recipe · [R03 Competitor Live Ad Library & Landing-Page Offer Drift Recipe](../recipes/competitor-ad-and-landing-intel.md)

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Supply brand_or_domain (optional country, platforms, verify_landing_pages).

Does not guess live ads; $0 HTTP 503 if all ad feeds fail.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "competitor-ad-angle-tracker",
  "source": "recipe",
  "input": {
    "brand_or_domain": "ridge.com",
    "country": "US",
    "platforms": [
      "meta",
      "google"
    ],
    "verify_landing_pages": true
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 20,
  "max_credits": 60
}
```

Successful runs cost 20 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

## Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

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
| `samples` | array<object ({ observed_at, scope_id, complete, truncated, ads, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `scope_id`, `complete`, `truncated`, `ads`, `comments`, `native_account`, `unconfirmed_comment_ids`. |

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

## Snapshot workflow and examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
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
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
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

## Snapshot limits and billing

- **Per Preview / First Report Claim:** `8 credits` (`$0.08`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

## Other Asynchronous Monitors

- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
