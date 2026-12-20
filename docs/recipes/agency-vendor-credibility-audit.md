# R26: B2B Agency & Outsourcing Vendor Credibility Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/agency-vendor-credibility-audit` · MCP `audit_b2b_agency_credibility` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Clutch Agency Profiles
- Clutch Verified Client Reviews
- Trustpilot Business Review Summary
- LinkedIn Company Profiles
- Ahrefs Domain Authority Metrics
- Google Search Results

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/agency-vendor-credibility-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VERIFIED_CREDIBLE_AGENCY",
  "agency": "sample_agency",
  "domain": "simform.com",
  "summary": "Illustrative sanitized R26 (Agency Credibility Audit) sample report. Call /v1/recipes/agency-vendor-credibility-audit for live data.",
  "clutch_signals": {
    "rating": 4.4,
    "reviews_sampled": 12,
    "hourly_rate_band": "https://example.com/public-evidence",
    "min_project_size": "sample_min_project_size",
    "claimed_employees": "sample_claimed_employees",
    "founded_year": 12
  },
  "independent_corroboration": {
    "trustpilot_rating": 4.4,
    "trustpilot_review_count": 12,
    "rating_gap_clutch_minus_tp": 4.4,
    "ahrefs_domain_rating": 4.4,
    "linkedin_headcount": 12,
    "domain_age_years": 15
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Clutch Agency Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Clutch Verified Client Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Public RDAP domain registration-age lookup",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R26",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R26-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
