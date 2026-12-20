# Async Monitor #5: SaaS switch triggers

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `saas-churn-trigger-digest`
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`
> **Recipe runs** 25 credits ($0.25) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ${UNITCOSTLAB_API_KEY}`)
> **Target Audience:** SaaS product and competitive research teams

## Overview

Compare switches in both directions. Link reposts to original cases, separate incentives and open intent, and rank reasons supported by distinct moves. Accepts de-identified G2 and Capterra fields.

## Scheduled recipe · [R07 SaaS Renewal Leverage and Churn Risk Signals](../recipes/saas-renewal-churn-intel.md)

**Verified call**. Reddit evidence is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Supply the vendor domain.

No measured churn rate, guaranteed savings or security clearance.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "saas-churn-trigger-digest",
  "source": "recipe",
  "input": {
    "domain": "slack.com"
  },
  "interval_hours": 24,
  "retention_days": 14,
  "confirm_credits": 25,
  "max_credits": 75
}
```

Successful runs cost 25 credits each, including runs with no changes. The job pauses at its credit limit. Creation, failed runs, status checks and report claims in recipe mode cost $0.00.

## Snapshot mode

Use authorized, de-identified snapshots for the workflows below. These jobs analyze supplied samples only.

## Supported Scenarios (1 Built-In Presets)

- **B008** — Which issues led to a reported move between two tools?

## Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `products` | tuple<string, string> | **Yes** | minItems: `2`, maxItems: `2` | — |
| `pilot` | object ({ from, trigger, min_excess_cases, currency, spend_minor, ... }) | No | — | Optional buyer threshold. Matched cancellations minus opposing unflagged reports in this sample only. |
| `lookback_days` | integer | No | min: `1`, max: `90` | Ledger event window, default 30 days. |
| `join_days` | integer | No | min: `0`, max: `30` | Maximum ticket-to-termination distance, default 7 days. |
| `samples` | array<object ({ observed_at, reports, reviews, ledger, complete, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `reports`, `reviews`, `ledger`, `complete`, `discussion`. |

## Snapshot workflow and examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "saas-churn-trigger-digest",
  "input": {
    "products": [
      "board-a",
      "board-b"
    ],
    "samples": [
      {
        "observed_at": "2026-05-01T09:00:00Z",
        "reports": [
          {
            "case_id": "r1",
            "source": "reddit",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r2",
            "source": "capterra",
            "status": "complaint",
            "from": "board-a",
            "triggers": [
              "support"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-08T09:00:00Z",
        "reports": [
          {
            "case_id": "repost",
            "origin_id": "r1",
            "source": "hacker_news",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r3",
            "source": "reddit",
            "status": "considering",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "export"
            ]
          }
        ],
        "reviews": [
          {
            "id": "r4",
            "source": "capterra",
            "product": "board-a",
            "switchedFrom": [
              {
                "slug": "board-b"
              }
            ],
            "reason_tags": [
              "integration"
            ],
            "incentivized": true
          },
          {
            "id": "r5",
            "source": "g2",
            "productSlug": "board-b",
            "switchedFrom": true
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
  "product": "saas-churn-trigger-digest",
  "input": {
    "products": [
      "board-a",
      "board-b"
    ],
    "samples": [
      {
        "observed_at": "2026-05-01T09:00:00Z",
        "reports": [
          {
            "case_id": "r1",
            "source": "reddit",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r2",
            "source": "capterra",
            "status": "complaint",
            "from": "board-a",
            "triggers": [
              "support"
            ]
          }
        ]
      },
      {
        "observed_at": "2026-05-08T09:00:00Z",
        "reports": [
          {
            "case_id": "repost",
            "origin_id": "r1",
            "source": "hacker_news",
            "status": "switched",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "price"
            ]
          },
          {
            "case_id": "r3",
            "source": "reddit",
            "status": "considering",
            "from": "board-a",
            "to": "board-b",
            "triggers": [
              "export"
            ]
          }
        ],
        "reviews": [
          {
            "id": "r4",
            "source": "capterra",
            "product": "board-a",
            "switchedFrom": [
              {
                "slug": "board-b"
              }
            ],
            "reason_tags": [
              "integration"
            ],
            "incentivized": true
          },
          {
            "id": "r5",
            "source": "g2",
            "productSlug": "board-b",
            "switchedFrom": true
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
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
