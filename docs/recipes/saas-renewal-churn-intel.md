# R07: SaaS Renewal Leverage and Churn Risk Signals

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/saas-renewal-churn-intel` · MCP `saas_renewal_churn_intel` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before a SaaS subscription renewal to assess churn risk, customer sentiment, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 sentiment, Similarweb traffic, LinkedIn hiring, Reddit and vendor status for renewal talking points. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

- **Domain**: SaaS procurement
- **Built For**: Software buyers, FinOps and vendor management teams
- **Latency Target**: 3–16s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/saas-renewal-churn-intel
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/saas-renewal-churn-intel`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/saas-renewal-churn-intel.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Public SaaS vendor domain only, e.g. slack.com. Used for pricing, traffic and vendor identity checks. |
| `g2_slug` | string | no | Optional G2 product slug if it differs from the domain brand. The vendor must still match. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- G2 Software Profile
- Similarweb Web Traffic
- LinkedIn Company Profiles
- LinkedIn Job Postings
- Reddit Discussions

### Official, Public & Analytical Sources

- Vendor pricing page
- Vendor Statuspage API
- npm and OSV for pinned pricing page scripts

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/saas-renewal-churn-intel \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"slack.com"}'
```

## Example Input

```json
{
  "domain": "slack.com"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/saas-renewal-churn-intel/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "REVIEW_BEFORE_RENEWAL",
  "domain": "slack.com",
  "summary": "Illustrative sanitized R07 (R07 SaaS Renewal) sample report. Call /v1/recipes/saas-renewal-churn-intel for live data.",
  "g2": {
    "product": "sample_product",
    "slug": "sample_slug",
    "rating_5": 4.4,
    "reviews": 12
  },
  "traffic": {
    "monthly_visits": 12,
    "month": "sample_month",
    "change_pct": 24.5
  },
  "team": {
    "employees": 12,
    "change_pct": 24.5,
    "linkedin_job_sample": 12
  },
  "reddit": {
    "matched_posts": 12,
    "switching_mentions": 12
  },
  "public_pricing": [
    {
      "plan": "sample_plan",
      "unit": "sample_unit",
      "monthly_usd": 49.99,
      "annual_usd": 49.99
    }
  ],
  "status_indicator": "sample_status_indicator",
  "pricing_page_osv": {
    "npm_release": "sample_npm_release",
    "advisories": 12
  },
  "renewal_leverage": [
    "sample_renewal_leverage_0"
  ],
  "data_freshness": {
    "oldest_fetch": "2026-12-20T12:00:00.000Z",
    "window": "sample_window"
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "G2 Software Profile",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Similarweb Web Traffic",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Vendor pricing page",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R07",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R07-sample-001"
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
    "name": "saas_renewal_churn_intel",
    "arguments": {
      "domain": "slack.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
