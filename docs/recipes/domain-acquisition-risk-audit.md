# R19: Domain Acquisition, SEO Penalty & PBN Risk Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/domain-acquisition-risk-audit` · MCP `audit_domain_acquisition_risk` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before buying an expired, auction or brand domain to detect SEO penalties, PBN link decay, spam anchors and Wayback history gaps. Requires target domain (optional asking_price_usd and include_anchors). Fuses Ahrefs DR, live-vs-all-time backlinks, top-5 anchors, Google indexation, Similarweb traffic and Wayback history into a risk verdict. $0.50/call ($0 on errors). Not for brand AI search citation audits or company KYB checks.

- **Domain**: Domain Investing, SEO Due Diligence & M&A
- **Built For**: Domain investors, SEO agencies, niche-site acquirers, and brand M&A diligence agents
- **Latency Target**: 4–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/domain-acquisition-risk-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/domain-acquisition-risk-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/domain-acquisition-risk-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target domain being evaluated for acquisition, expired-domain auction or brand transfer (e.g. "cloudflare.com"). |
| `asking_price_usd` | number | no | Optional seller asking price or auction bid in USD to benchmark price per referring domain and authority. |
| `include_anchors` | boolean | no | Set true to inspect top-5 Ahrefs backlink anchor texts (hard-capped at limit=5) for PBN/casino/pharma spam. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Ahrefs Domain Authority Metrics
- Ahrefs Backlink Profile
- Similarweb Web Traffic
- Google Search Results
- Ahrefs Anchor Text Profile
- Web Technology Stack Detection
- Google AI Overview

### Official, Public & Analytical Sources

- Wayback Machine CDX archive history API
- Deterministic PBN / link-decay / de-indexation risk model

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/domain-acquisition-risk-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","asking_price_usd":15000,"include_anchors":true}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "asking_price_usd": 15000,
  "include_anchors": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/domain-acquisition-risk-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "CLEAN_ACQUISITION_CANDIDATE",
  "domain": "cloudflare.com",
  "summary": "Illustrative sanitized R19 (Domain Acquisition Risk) sample report. Call /v1/recipes/domain-acquisition-risk-audit for live data.",
  "authority_and_links": {
    "domain_rating": 4.4,
    "ahrefs_rank": 12,
    "live_backlinks": 12,
    "all_time_backlinks": 12,
    "live_refdomains": 12,
    "all_time_refdomains": 12,
    "refdomain_survival_pct": 24.5,
    "top_anchors": [
      "sample_top_anchors_0"
    ],
    "spam_anchor_hits": 12
  },
  "indexation_and_history": {
    "google_indexed_sample_count": 12,
    "google_ai_overview_present": false,
    "monthly_web_visits": 12,
    "detected_tech_count": 12,
    "wayback_snapshots": 12,
    "wayback_first_year": 12,
    "wayback_last_year": 12,
    "wayback_redirect_or_error_pct": 24.5,
    "asking_price_per_live_refdomain_usd": 49.99
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Ahrefs Domain Authority Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Ahrefs Backlink Profile",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Wayback Machine CDX archive history API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R19",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R19-sample-001"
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
    "name": "audit_domain_acquisition_risk",
    "arguments": {
      "domain": "cloudflare.com",
      "asking_price_usd": 15000,
      "include_anchors": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
