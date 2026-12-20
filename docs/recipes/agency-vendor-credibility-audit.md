# R26: B2B Agency & Outsourcing Vendor Credibility Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/agency-vendor-credibility-audit` · MCP `audit_b2b_agency_credibility` · **50 credits (`$0.50`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before signing a dev-shop or marketing agency retainer to cross-check Clutch vs Trustpilot and domain age. Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd). Fuses Clutch reviews, Trustpilot summary, Ahrefs DR and RDAP age into divergence flags and a vendor verdict. $0.50/call ($0 on errors). Not for SaaS renewals, factory audits, or contract law.

- **Domain**: B2B Vendor Procurement & Outsourcing Diligence
- **Built For**: VP Engineering, procurement leads, startup founders, and marketing buyers
- **Latency Target**: 4–12s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/agency-vendor-credibility-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/agency-vendor-credibility-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/agency-vendor-credibility-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `clutch_slug` | string | yes | Clutch agency profile slug (e.g. "simform", "bairesdev", "thoughtbot"). |
| `domain` | string | yes | Agency primary website domain for Trustpilot, Ahrefs DR and RDAP registration-age checks (e.g. "simform.com"). |
| `linkedin_url` | string | no | Optional LinkedIn company URL to cross-check claimed headcount vs verified staff count. |
| `quoted_hourly_rate_usd` | number | no | Optional hourly rate quoted in the vendor proposal to test against Clutch published rate bands. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `clutch_company_profile` | `clutch:/get_company_profile` | Required | `$0.02` | `default` | Clutch B2B agency profile: verified rating, min project size, hourly rate, headcount and service mix |
| `clutch_company_reviews` | `clutch:/get_company_reviews` | Required | `$0.01` | `default` | Clutch verified client project reviews with ratings, project budgets, timelines and service lines |
| `trustpilot_review_summary` | `trustpilot:/get_company_review_summary` | Required | `$0.05` | `default` | Trustpilot company rating breakdown, review topics, AI complaint summary and recent review texts |
| `linkedin_company` | `litescrape:/linkedin/company` | Optional | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `ahrefs_domain_rating` | `ahrefs:/site-explorer/domain-rating` | Optional | `$0.00129` | `default` | Ahrefs Domain Rating (0-100) and global link-authority rank for a target domain |
| `google_search` | `litescrape:/google/search` | Optional | `$0.00015` | `default` | Google organic SERP top results & rank positions |

## Free Official Feeds & Local Engines

- Public RDAP domain registration-age lookup
- Cross-platform rating divergence detector

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/agency-vendor-credibility-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"clutch_slug":"simform","domain":"simform.com","quoted_hourly_rate_usd":85}'
```

## Example Input

```json
{
  "clutch_slug": "simform",
  "domain": "simform.com",
  "quoted_hourly_rate_usd": 85
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_b2b_agency_credibility",
    "arguments": {
      "clutch_slug": "simform",
      "domain": "simform.com",
      "quoted_hourly_rate_usd": 85
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
