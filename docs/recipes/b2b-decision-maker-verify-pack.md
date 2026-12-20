# R41: B2B Org Mail-Pattern, Activity & Funding Reachability Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/b2b-decision-maker-verify-pack` · MCP `verify_b2b_org_reachability` · **65 credits (`$0.65`)** · Upstream Cost Cap `$0.1200` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding. Requires root domain (optional company_name, department, linkedin_profile_url). Checks Hunter.io contacts, Apollo and DNS. LinkedPulse or Fundable may supplement the result. $0.65/call ($0 on errors). Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions.

- **Domain**: B2B Sales Ops & Outbound Verification
- **Built For**: RevOps teams, enterprise SDRs, and B2B outbound automation agents
- **Latency Target**: 4–14s live Hunter × Apollo × LinkedPulse × Fundable × DNS
- **Portal Page**: https://api.unitcostlab.com/recipes/b2b-decision-maker-verify-pack
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/b2b-decision-maker-verify-pack.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target B2B company root domain (e.g. "cloudflare.com", "linear.app"). |
| `company_name` | string | no | Optional display name to improve Apollo and Fundable entity matching. |
| `department` | string | no | Optional Hunter.io department filter for decision-maker contact discovery. |
| `linkedin_profile_url` | string | no | Optional personal LinkedIn profile URL (https://www.linkedin.com/in/...) to verify recent posting activity via LinkedPulse. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `hunterio_domain_search` | `hunterio:/domain-search` | Required | `$0.0245` | `default` | Hunter.io corporate domain email pattern, accept-all flag and up to 10 decision-maker addresses (1 billing block) |
| `apollo_org_enrich` | `apollo:/organizations/enrich` | Required | `$0.026` | `default` | Apollo B2B organization enrichment: headcount, industry, revenue range, funding and HQ address |
| `linkedpulse_activity_check` | `linkedpulse:/v1/activity-check` | Optional | `$0.02` | `default` | LinkedPulse personal LinkedIn profile recent posting/engagement activity liveness check |
| `fundable_company` | `fundable:/company` | Optional | `$0.06` | `default` | Fundable company profile: funding rounds, total raised, latest valuation, investors and headcount |

## Free Official Feeds & Local Engines

- Live DNS MX, SPF & DMARC mail-deliverability check

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/b2b-decision-maker-verify-pack \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"linear.app","company_name":"Linear","department":"executive"}'
```

## Example Input

```json
{
  "domain": "linear.app",
  "company_name": "Linear",
  "department": "executive"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "verify_b2b_org_reachability",
    "arguments": {
      "domain": "linear.app",
      "company_name": "Linear",
      "department": "executive"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **65 credits** (`$0.65` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1200`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
