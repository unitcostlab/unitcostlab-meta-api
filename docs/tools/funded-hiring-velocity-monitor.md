# Async Monitor #2: Post-funding and federal award hiring monitor

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Monitors Catalog](https://api.unitcostlab.com/v1/monitors)

> **Product Slug:** `funded-hiring-velocity-monitor`
> **Endpoints:** `POST https://api.unitcostlab.com/v1/monitors/preview` · `POST https://api.unitcostlab.com/v1/monitors/jobs`
> **Recipe runs** 20 credits ($0.20) per successful run. **Snapshot mode** 8 credits ($0.08) per preview or first report claim.
> **Auth:** Prepaid Bearer API key only (`Authorization: Bearer ${UNITCOSTLAB_API_KEY}`)
> **Target Audience:** Sales intelligence and government contracting teams

## Overview

Track net openings, returning roles, regional moves and sustained additions after funding or an award. Supply authorized Greenhouse or Ashby field projections or stable scoped job IDs.

## Scheduled recipe · [R12 Hiring Velocity and SEC Form D Funding Signals](../recipes/hiring-funding-velocity.md)

**Verified call**. SEC Form D records are optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Supply the company domain.

Open jobs cannot prove hires. Form D cannot prove a closed round.

Submit the following JSON to `POST /v1/monitors/jobs` with a prepaid Bearer key to authorize recurring charges. Check the deployed source configuration first.

```json
{
  "product": "funded-hiring-velocity-monitor",
  "source": "recipe",
  "input": {
    "domain": "cloudflare.com"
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

- **B009** — Compare openings after a funding round without counting duplicates or a subsidiary
- **B010** — Check award recipient openings in the contract performance region

## Snapshot Input Schema

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `event` | object ({ kind, funding_id, occurred_at, occurred_on, time_zone, ... }) \| object ({ kind, contract_id, uei, occurred_at, occurred_on, ... }) \| object ({ kind, company_id, employer_domain, time_zone, usaspending }) \| object ({ kind, company_id, employer_domain, region, aviato }) | **Yes** | — | — |
| `qualification` | object ({ min_sustained_net, department, board_id, lead_order, decision_at, ... }) | No | — | Minimum sustained new roles after subtracting removed roles, before allocating sales effort. |
| `samples` | array<object ({ observed_at, company_id, employer_domain, region, uei, ... })> | **Yes** | minItems: `1`, maxItems: `64` | List of items containing: `observed_at`, `company_id`, `employer_domain`, `region`, `uei`, `complete`, `job_ids`, `board`. |

## Snapshot workflow and examples

### 1. Run an Immediate Stateless Preview (`POST /v1/monitors/preview`)

Evaluates your snapshot series immediately and charges `8 credits` (`$0.08`) on a valid report (supports `Idempotency-Key`):

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/monitors/preview" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "funded-hiring-velocity-monitor",
  "input": {
    "event": {
      "company_id": "company-17",
      "employer_domain": "orbit.example",
      "region": "US-WA",
      "kind": "funding",
      "funding_id": "round-08",
      "occurred_at": "2026-05-03T09:00:00-07:00"
    },
    "samples": [
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-02T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R1",
          "R2"
        ]
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-04T18:00:00Z",
        "complete": false,
        "job_ids": []
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-05T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R2",
          "R2",
          "R3",
          "R4"
        ]
      },
      {
        "company_id": "subsidiary-1",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-06T18:00:00Z",
        "complete": true,
        "job_ids": [
          "S1"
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
  "product": "funded-hiring-velocity-monitor",
  "input": {
    "event": {
      "company_id": "company-17",
      "employer_domain": "orbit.example",
      "region": "US-WA",
      "kind": "funding",
      "funding_id": "round-08",
      "occurred_at": "2026-05-03T09:00:00-07:00"
    },
    "samples": [
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-02T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R1",
          "R2"
        ]
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-04T18:00:00Z",
        "complete": false,
        "job_ids": []
      },
      {
        "company_id": "company-17",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-05T18:00:00Z",
        "complete": true,
        "job_ids": [
          "R2",
          "R2",
          "R3",
          "R4"
        ]
      },
      {
        "company_id": "subsidiary-1",
        "employer_domain": "orbit.example",
        "region": "US-WA",
        "observed_at": "2026-05-06T18:00:00Z",
        "complete": true,
        "job_ids": [
          "S1"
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
- [SEC disclosure and earnings clock](./sec-rumor-earnings-clock.md) (`6 cr` / `$0.06`)
- [Competitor ad angles and brand search](./competitor-ad-angle-tracker.md) (`8 cr` / `$0.08`)
- [SaaS switch triggers](./saas-churn-trigger-digest.md) (`8 cr` / `$0.08`)
- [Public disclosure timeline](./patent-prior-art-timeline.md) (`12 cr` / `$0.12`)
