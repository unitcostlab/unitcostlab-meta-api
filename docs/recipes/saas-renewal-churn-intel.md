# R07: SaaS Renewal Leverage and Churn Risk Signals

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/saas-renewal-churn-intel` · MCP `saas_renewal_churn_intel` · **25 credits (`$0.25`)** · Upstream Cost Cap `$0.0150` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before a SaaS contract renewal to assess churn signals, public pricing and negotiation leverage. Supply the vendor domain. Checks G2 reputation, Similarweb traffic, LinkedIn hiring, Reddit and vendor status to suggest renewal terms. $0.25/call ($0 on errors). No measured churn rate, guaranteed savings or security clearance.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `g2_profile` | `everyinfra:/g2/profile` | Required | `$0.001389` | `default` | G2 SaaS product rating, review count & category positioning |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Optional | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `linkedin_company` | `litescrape:/linkedin/company` | Optional | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |
| `reddit_search` | `anyapi:/reddit.search` | Optional | `$0.0003` | `backchannel` | Reddit live thread search (locked route: backchannel) |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0150`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
