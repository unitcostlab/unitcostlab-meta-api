# Async Monitor #6: Public disclosure timeline

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `patent-prior-art-timeline`
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 12 credits ($0.12) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ${UNITCOSTLAB_API_KEY}`)
> **Target Audience:** R&D and patent search teams

## Overview

Verify patent index leads against publication records. Compare features in one version before a cutoff, then collapse families, arXiv versions and syndicated news for the timeline.

## Scheduled recipe · [R11 Patent Prior Art, Claims & Academic Overlap](../recipes/patent-prior-art-landscape.md)

**Verified call**. The first release check returned HTTP 503. A repeat request succeeded. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Supply invention keywords or a publication number, optionally a patent office.

Screening only. No patentability, novelty or freedom-to-operate opinion.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "patent-prior-art-timeline",
  "source": "recipe",
  "input": {
    "query": "wireless charging"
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

## Supported Scenarios (1 Built-In Presets)

- **B036** — Which public document appeared first for a prototype?

## Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `topic` | string | **Yes** | minLen: `1`, maxLen: `100` | — |
| `cutoff_on` | string | No | format: `date` | Exclusive research cutoff. Same-day publications require time evidence. |
| `cutoff_source` | object ({ publication_id, basis }) | No | — | Use the specified EP original as a date reference only. Select B220 filing or publication explicitly. No priority inference. |
| `required_features` | array<string> | No | minItems: `1`, maxItems: `8` | Short IDs to compare within each document. |
| `samples` | array<object ({ observed_at, leads, records })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `leads`, `records`. |

## Snapshot workflow and examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `12 credits` (`$0.12`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "patent-prior-art-timeline",
  "input": {
    "topic": "Example optical alignment mechanism",
    "cutoff_on": "2026-03-15",
    "required_features": [
      "sensor",
      "feedback"
    ],
    "samples": [
      {
        "observed_at": "2026-04-15T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "US20260000001A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-04-02"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v2",
            "published_on": "2026-03-20",
            "features": [
              "sensor",
              "feedback"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story?utm_source=feed",
            "published_on": "2026-02-21"
          }
        ]
      },
      {
        "observed_at": "2026-04-22T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "EP1234567A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-03-01",
            "features": [
              "sensor",
              "feedback"
            ],
            "locator": "Claim 2"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v1",
            "submitted_on": "2026-02-01",
            "published_on": "2026-02-03",
            "features": [
              "sensor"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story",
            "published_on": "2026-02-21"
          },
          {
            "kind": "patent",
            "family_id": "F2",
            "publication_id": "WO2025000001A1",
            "priority_on": "2021-02-01",
            "filed_on": "2022-01-10"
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
  "product": "patent-prior-art-timeline",
  "input": {
    "topic": "Example optical alignment mechanism",
    "cutoff_on": "2026-03-15",
    "required_features": [
      "sensor",
      "feedback"
    ],
    "samples": [
      {
        "observed_at": "2026-04-15T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "US20260000001A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-04-02"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v2",
            "published_on": "2026-03-20",
            "features": [
              "sensor",
              "feedback"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story?utm_source=feed",
            "published_on": "2026-02-21"
          }
        ]
      },
      {
        "observed_at": "2026-04-22T10:00:00Z",
        "records": [
          {
            "kind": "patent",
            "family_id": "F1",
            "publication_id": "EP1234567A1",
            "priority_on": "2023-08-10",
            "filed_on": "2024-08-09",
            "published_on": "2026-03-01",
            "features": [
              "sensor",
              "feedback"
            ],
            "locator": "Claim 2"
          },
          {
            "kind": "arxiv",
            "arxiv_id": "2602.00001v1",
            "submitted_on": "2026-02-01",
            "published_on": "2026-02-03",
            "features": [
              "sensor"
            ]
          },
          {
            "kind": "news",
            "url": "https://press.example/story",
            "published_on": "2026-02-21"
          },
          {
            "kind": "patent",
            "family_id": "F2",
            "publication_id": "WO2025000001A1",
            "priority_on": "2021-02-01",
            "filed_on": "2022-01-10"
          }
        ]
      }
    ]
  },
  "interval_hours": 24,
  "retention_days": 14,
  "report_mode": "changes_only",
  "max_credits": 120
}'
```

### 3. Append Samples, Manage Lifecycle & Claim Versioned Reports

- List live monitor definitions, schemas & limits: `GET https://api.unitcostlab.com/v1/monitors`
- List jobs / inspect one job: `GET /v1/monitors/jobs` · `GET /v1/monitors/jobs/:jobId`
- Append new snapshots to a job: `POST /v1/monitors/jobs/:jobId/samples`
- Pause, resume, or delete a job: `POST /v1/monitors/jobs/:jobId/pause` · `/resume` · `DELETE /v1/monitors/jobs/:jobId`
- Claim a generated report version: `POST /v1/monitors/jobs/:jobId/reports/:version/claim` (**first claim charges credits; repeated claims of the same version cost `$0.00`**)

## Snapshot limits and billing

- **Per Preview / First Report Claim:** `12 credits` (`$0.12`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

## Other Asynchronous Monitors

- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
