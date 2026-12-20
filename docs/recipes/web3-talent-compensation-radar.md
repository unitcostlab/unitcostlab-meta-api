# R44: Web3 & AI Engineering Compensation & Hiring Health Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/web3-talent-compensation-radar` · MCP `scan_web3_talent_comp_radar` · **45 credits (`$0.45`)** · Upstream Cost Cap `$0.0900` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `web3_career_company_jobs` | `web3.career:/get_company_jobs` | Required | `$0.01` | `default` | Web3.career active job listings and disclosed crypto engineering salary bands by company_slug |
| `wellfound_company_jobs` | `wellfound:/get_company_jobs` | Required | `$0.02` | `default` | Wellfound startup job board openings with base salary and equity ranges by company_slug |
| `builtin_search_jobs` | `builtin:/search_jobs` | Required | `$0.01` | `default` | Built In US tech job search with salary bands, work arrangement and employer hiring volume |
| `surf_project_detail` | `surf:/project/detail` | Required | `$0.012` | `default` | Surf crypto/DeFi project profile: token price, market cap, FDV, circulating supply, chains and funding |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0900`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
