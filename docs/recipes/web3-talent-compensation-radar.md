# R44: Web3 & AI Engineering Compensation & Hiring Health Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/web3-talent-compensation-radar` · MCP `scan_web3_talent_comp_radar` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when benchmarking Web3 or AI engineering salary bands, remote mix and hiring velocity for a specific startup or protocol. Requires company_slug and role_query (optional github_org, location). Reports Web3.career and Wellfound employer pay separately from Built In market benchmarks. $0.45/call ($0 on errors). Not for broad general-enterprise Glassdoor culture reviews or executive background checks.

- **Domain**: Web3 & AI Technical Talent Intelligence
- **Built For**: Engineering leaders, technical recruiters, and senior Web3/AI job candidates
- **Latency Target**: 4–16s live Web3.career × Wellfound × Built In × Surf × GitHub
- **Portal Page**: https://api.unitcostlab.com/recipes/web3-talent-compensation-radar
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/web3-talent-compensation-radar`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/web3-talent-compensation-radar.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_slug` | string | yes | Company URL slug for Web3.career and Wellfound job boards (e.g. "coinbase", "uniswap", "anthropic"). |
| `role_query` | string | yes | Target engineering or protocol role keyword for Built In US salary benchmarking (e.g. "Solidity Engineer", "Rust Systems Engineer"). |
| `github_org` | string | no | Optional public GitHub organization slug to cross-check live open-source repository velocity. |
| `location` | string | no | Optional US city filter for Built In job search (e.g. "New York", "San Francisco"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Web3.career Job Postings
- Wellfound Startup Job Openings
- Built In Tech Job Postings
- Web3 Protocol Overview

### Official, Public & Analytical Sources

- GitHub Public Organization API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/web3-talent-compensation-radar \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_slug":"coinbase","role_query":"Rust Engineer","github_org":"coinbase"}'
```

## Example Input

```json
{
  "company_slug": "coinbase",
  "role_query": "Rust Engineer",
  "github_org": "coinbase"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/web3-talent-compensation-radar/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "AGGRESSIVE_FUNDED_HIRING",
  "company_slug": "coinbase",
  "role_query": "Rust Engineer",
  "summary": "Illustrative sanitized R44 (Web3/AI Comp Radar) sample report. Call /v1/recipes/web3-talent-compensation-radar for live data.",
  "hiring_and_comp": {
    "web3_career_open_roles": 12,
    "wellfound_open_roles": 12,
    "builtin_benchmark_roles": 12,
    "company_salary_samples": 12,
    "benchmark_salary_samples": 12,
    "benchmark_median_salary_usd": 12,
    "median_salary_usd": 12,
    "p25_salary_usd": 12,
    "p75_salary_usd": 12,
    "remote_role_share_pct": 24.5
  },
  "org_engineering_health": {
    "surf_project_tracked": false,
    "surf_total_raise_usd": 49.99,
    "github_public_repos": 12,
    "github_followers": 12
  },
  "sample_roles": [
    "sample_sample_roles_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Web3.career Job Postings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Wellfound Startup Job Openings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "GitHub Public Organization API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R44",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R44-sample-001"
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
    "name": "scan_web3_talent_comp_radar",
    "arguments": {
      "company_slug": "coinbase",
      "role_query": "Rust Engineer",
      "github_org": "coinbase"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
