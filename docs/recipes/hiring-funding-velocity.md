# R12: Hiring Velocity and SEC Form D Funding Signals

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/hiring-funding-velocity` · MCP `hiring_funding_velocity` · **20 credits (`$0.20`)** · Upstream Cost Cap `$0.0050` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures. Supply the company domain. Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales. $0.20/call ($0 on errors). Open jobs cannot prove hires. Form D cannot prove a closed round.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `linkedin_company` | `litescrape:/linkedin/company` | Required | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0050`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
