# Async Monitor #6: Public disclosure timeline

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `patent-prior-art-timeline`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Price:** `12 credits` (`$0.12` per preview or first claim of each report version; repeat claims cost `$0.00`)  
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** R&D and patent search teams  
> **Input Policy:** Authorized, de-identified caller-supplied snapshots only

[Free sample report](https://api.unitcostlab.com/monitors/patent-prior-art-timeline) · [Monitor OpenAPI](https://api.unitcostlab.com/monitors/patent-prior-art-timeline/openapi.json) · [Workflows](../../ops/monitor-distribution/README.md)

**Streamable HTTP MCP** `https://api.unitcostlab.com/mcp/monitors/patent-prior-art-timeline`

Anonymous tool discovery is free. This endpoint exposes `analyze_patent_prior_art_timeline` and seven job tools. [See the MCP guide](../monitor-mcp.md) for authorization, pricing and retries.

## Overview

Verify patent index leads against publication records. Compare features in one version before a cutoff, then collapse families, arXiv versions and syndicated news for the timeline.

Unlike synchronous single-shot endpoints (`#1–#38`), asynchronous monitors evaluate multi-day or multi-snapshot series over time, store versioned diff reports (`all_updates` or `changes_only`), accept incremental sample uploads (`POST /v1/monitors/jobs/:jobId/samples`), and let callers claim each report version on demand.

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

## Workflow & Usage Examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `12 credits` (`$0.12`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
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
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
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

## Limits & Billing Contract

- **Per Preview / First Report Claim:** `12 credits` (`$0.12`).
- **Repeat Claims & Errors:** Re-reading an already-claimed report version and any `400/401/402/413/429` error cost **`$0.00`**.
- **Hard Guardrails:** Max body `65,536` bytes, max `64` samples per batch, max `10` active jobs per API key, `interval_hours` `1–168`, `retention_days` `1–30`, explicit `max_credits` cap up to `1,000`.

## Other Asynchronous Monitors

- [AI citations vs organic search visibility](./geo-vs-seo-visibility-monitor.md) (`12 cr` / `$0.12`)
- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
