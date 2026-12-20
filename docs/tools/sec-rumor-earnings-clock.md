# Async Monitor #3: SEC disclosure and earnings clock

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `sec-rumor-earnings-clock`
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`
> **Recipe runs** 25 credits ($0.25) per successful run. **Snapshot mode** 6 credits ($0.06) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ${UNITCOSTLAB_API_KEY}`)
> **Target Audience:** Financial news desks, corporate researchers and investor relations teams

## Overview

Match SEC acceptance times by CIK, event or fiscal quarter. Flag corrections, reposts and stale alerts. Compare issuer guidance and model estimates with first eligible filings.

## Scheduled recipe · [R08 SEC Insider Trading, Filings & Sentiment Audit](../recipes/sec-insider-filings-audit.md)

**Verified call**. Reddit sentiment is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Supply one ticker or SEC CIK.

No investment advice, RSU coverage or 10b5-1 classification.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "sec-rumor-earnings-clock",
  "source": "recipe",
  "input": {
    "ticker": "AAPL"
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

## Supported Scenarios (3 Built-In Presets)

- **B067** — Trace a syndicated report, a formal correction and an unverified event
- **B046** — Separate a cross-midnight earnings alert from an old recap and a quarter mismatch
- **B098** — Compare a revised peer calendar with SEC acceptance dates in New York

## Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `ciks` | array<string> | **Yes** | minItems: `1`, maxItems: `32` | Issuer or peer group to monitor. |
| `time_zone` | string | **Yes** | maxLen: `64` | — |
| `freshness_hours` | integer | No | default: `24`, min: `1`, max: `168` | — |
| `decision_at` | string | No | maxLen: `40`, format: `date-time` | Editorial decision time. Omit for a historical evaluation as of the latest observation. |
| `wire_order` | object ({ budget_minor, currency, embargo_until, quote, dispatch_log }) | No | — | Nonrefundable syndication quote and the actual channel log for a single attributed filing notice. |
| `samples` | array<object ({ observed_at, coverage_complete, news, filings, calendar, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `coverage_complete`, `news`, `filings`, `calendar`, `edgar`, `articles`, `unlinked_news`. |

## Snapshot workflow and examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `6 credits` (`$0.06`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "sec-rumor-earnings-clock",
  "input": {
    "ciks": [
      "0001000001"
    ],
    "time_zone": "America/New_York",
    "samples": [
      {
        "observed_at": "2026-04-06T21:00:00Z",
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000021",
            "accepted_at": "2026-04-06T19:00:00Z"
          }
        ],
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "wire-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-06T18:00:00Z"
          },
          {
            "cik": "0001000001",
            "origin_id": "wire-2",
            "article_id": "wire-2",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-05"
            },
            "published_at": "2026-04-06T17:00:00Z"
          }
        ]
      },
      {
        "observed_at": "2026-04-08T21:00:00Z",
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "copy-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-07T12:00:00Z"
          }
        ],
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000022",
            "accepted_at": "2026-04-08T16:00:00Z",
            "corrects_accession": "0001000001-26-000021"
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
  "product": "sec-rumor-earnings-clock",
  "input": {
    "ciks": [
      "0001000001"
    ],
    "time_zone": "America/New_York",
    "samples": [
      {
        "observed_at": "2026-04-06T21:00:00Z",
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000021",
            "accepted_at": "2026-04-06T19:00:00Z"
          }
        ],
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "wire-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-06T18:00:00Z"
          },
          {
            "cik": "0001000001",
            "origin_id": "wire-2",
            "article_id": "wire-2",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-05"
            },
            "published_at": "2026-04-06T17:00:00Z"
          }
        ]
      },
      {
        "observed_at": "2026-04-08T21:00:00Z",
        "news": [
          {
            "cik": "0001000001",
            "origin_id": "wire-1",
            "article_id": "copy-1",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "published_at": "2026-04-07T12:00:00Z"
          }
        ],
        "filings": [
          {
            "cik": "0001000001",
            "subject": {
              "event_id": "deal-7",
              "event_date": "2026-04-06"
            },
            "accession": "0001000001-26-000022",
            "accepted_at": "2026-04-08T16:00:00Z",
            "corrects_accession": "0001000001-26-000021"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 60
}'
```

### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

## Snapshot limits and billing

- **Per Preview / First Report Claim:** `6 credits` (`$0.06`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

## Other Asynchronous Monitors

- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
