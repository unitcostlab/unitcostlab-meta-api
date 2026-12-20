# R12: Hiring Velocity and SEC Form D Funding Signals

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/hiring-funding-velocity` · MCP `hiring_funding_velocity` · **20 credits (`$0.20`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when qualifying B2B leads before outreach by hiring velocity, new job openings month over month, or recent US funding. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

- **Domain**: B2B account research
- **Built For**: Sales, recruiting and investment research teams
- **Latency Target**: 3–15s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/hiring-funding-velocity
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/hiring-funding-velocity`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/hiring-funding-velocity.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Company website domain only, e.g. cloudflare.com. Used to verify the LinkedIn employer and locate its careers page. |
| `linkedin_slug` | string | no | Optional public LinkedIn company slug if it differs from the first domain label. The website must match. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- LinkedIn Company Profiles
- LinkedIn Job Postings

### Official, Public & Analytical Sources

- Employer-linked Greenhouse, Lever, Ashby or SmartRecruiters
- SEC EDGAR Form D index and filing XML

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/hiring-funding-velocity \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com"}'
```

## Example Input

```json
{
  "domain": "cloudflare.com"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/hiring-funding-velocity/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ACCELERATING",
  "domain": "cloudflare.com",
  "company": "sample_company",
  "employee_count": 12,
  "linkedin_job_sample": 12,
  "official_board": {
    "provider": "sample_provider",
    "token": "sample_token",
    "open_postings": 12,
    "complete": false
  },
  "posting_velocity": {
    "recent_30d": 12,
    "prior_30d": 12,
    "change_pct": 24.5
  },
  "form_d": {
    "issuer": "sample_issuer",
    "cik": "sample_cik",
    "accession": "sample_accession",
    "filed_on": "sample_filed_on",
    "first_sale_on": "sample_first_sale_on",
    "amount_sold_usd": 49.99,
    "source_url": "https://example.com/public-evidence"
  },
  "data_freshness": "sample_data_freshness",
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "LinkedIn Company Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "LinkedIn Job Postings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Employer-linked Greenhouse, Lever, Ashby or SmartRecruiters",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R12",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R12-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "hiring_funding_velocity",
    "arguments": {
      "domain": "cloudflare.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
