# Async Monitor #1: AI citations vs organic search visibility

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `geo-vs-seo-visibility-monitor`  
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`  
> **Price:** `12 credits` (`$0.12` per preview or first claim of each report version; repeat claims cost `$0.00`)  
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ama_live_...`)  
> **Target Audience:** SEO agencies, editors and brand growth teams  
> **Input Policy:** Authorized, de-identified caller-supplied snapshots only

[Free sample report](https://api.unitcostlab.com/monitors/geo-vs-seo-visibility-monitor) · [Monitor OpenAPI](https://api.unitcostlab.com/monitors/geo-vs-seo-visibility-monitor/openapi.json) · [Workflows](../../ops/monitor-distribution/README.md)

**Streamable HTTP MCP** `https://api.unitcostlab.com/mcp/monitors/geo-vs-seo-visibility-monitor`

Anonymous tool discovery is free. This endpoint exposes `analyze_geo_vs_seo_visibility_monitor` and seven job tools. [See the MCP guide](../monitor-mcp.md) for authorization, pricing and retries.

## Overview

Find a current top-ten page repeatedly skipped in favor of another source, or a cited page worth studying across low-backlink days. Supply authorized snapshots only.

Unlike synchronous single-shot endpoints (`#1–#38`), asynchronous monitors evaluate multi-day or multi-snapshot series over time, store versioned diff reports (`all_updates` or `changes_only`), accept incremental sample uploads (`POST /v1/monitors/jobs/:jobId/samples`), and let callers claim each report version on demand.

## Supported Scenarios (2 Built-In Presets)

- **B001** — Which high-ranking page repeatedly appears only in background links?
- **B073** — Which pages earn visible citations despite few measured backlinks?

## Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `site_domain` | string | **Yes** | maxLen: `253` | Tracked domain including its subdomains. |
| `low_backlink_max` | integer | No | — | Inclusive threshold for highlighting citations, set by the caller. |
| `edit` | object ({ page, query_id, model, market, source_id, ... }) | No | — | Check one proposed edit or a deployed canary before expanding it. |
| `samples` | array<object ({ observed_at, query_id, model, market, available_at, ... }) \| object ({ observed_at, query_id, model, market, coverage_complete, ... }) \| object ({ observed_at, query_id, market, coverage_complete, ranking, ... })> | **Yes** | minItems: `1`, maxItems: `64` | — |

## Workflow & Usage Examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `12 credits` (`$0.12`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "geo-vs-seo-visibility-monitor",
  "input": {
    "site_domain": "guide.example",
    "samples": [
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T12:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-02T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "daypack",
        "observed_at": "2026-06-02T10:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://guide.example/bags"
        ],
        "background_links": []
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
  "product": "geo-vs-seo-visibility-monitor",
  "input": {
    "site_domain": "guide.example",
    "samples": [
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-01T12:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "carry-on",
        "observed_at": "2026-06-02T09:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://shop.example/bags"
        ],
        "background_links": [
          "https://guide.example/bags"
        ]
      },
      {
        "query_id": "daypack",
        "observed_at": "2026-06-02T10:00:00Z",
        "model": "answer-v1",
        "market": "US-en",
        "source_id": "anyapi.bright-data",
        "organic_urls": [
          "https://shop.example/bags",
          "https://guide.example/bags"
        ],
        "visible_citations": [
          "https://guide.example/bags"
        ],
        "background_links": []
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

- [Post-funding and federal award hiring monitor](./funded-hiring-velocity-monitor.md) (`8 cr` / `$0.08`)
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
