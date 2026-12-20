# R40: AI-Resistant High-Value SEO Keyword Gap Blueprint

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/seo-content-moat-keyword-gap` · MCP `find_ai_resistant_seo_keyword_gaps` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when prioritizing SEO keywords that a domain can actually rank for without being cannibalized by Google AI Overviews. Requires domain and 1–3 keywords (optional country). Fuses Ahrefs keyword volume/KD/CPC, Domain Rating, Google AI Overview and Trends into a winnable keyword blueprint. $0.55/call ($0 on errors). Not for multi-model brand Share-of-Voice or expired-domain PBN acquisition checks.

- **Domain**: SEO & Content Moat Strategy
- **Built For**: Heads of SEO, content strategists, and SaaS demand-gen teams
- **Latency Target**: 5–18s live Ahrefs × Google AI Overview × Trends audit
- **Portal Page**: https://api.unitcostlab.com/recipes/seo-content-moat-keyword-gap
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/seo-content-moat-keyword-gap`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/seo-content-moat-keyword-gap.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target website root domain to benchmark Ahrefs Domain Rating against keyword difficulty (e.g. "linear.app"). |
| `keywords` | array | yes | 1 to 3 commercial or editorial seed keywords to audit for Ahrefs KD/volume, Google AI Overview cannibalization and Trends momentum. |
| `country` | string | no | Two-letter lowercase ISO country code for Ahrefs, Google AI Overview and Trends (default "us"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Ahrefs Keyword Search Metrics
- Ahrefs Domain Authority Metrics
- Google AI Overview
- Google Trends Search Interest

### Official, Public & Analytical Sources

- Deterministic Domain-Rating vs KD winnability & AI-Overview cannibalization scorer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/seo-content-moat-keyword-gap \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"linear.app","keywords":["issue tracking software","sprint planning tool"],"country":"us"}'
```

## Example Input

```json
{
  "domain": "linear.app",
  "keywords": [
    "issue tracking software",
    "sprint planning tool"
  ],
  "country": "us"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/seo-content-moat-keyword-gap/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_MOAT_WINNABLE_GAP",
  "domain": "linear.app",
  "summary": "Illustrative sanitized R40 (AI-Resistant SEO Gaps) sample report. Call /v1/recipes/seo-content-moat-keyword-gap for live data.",
  "domain_authority": {
    "ahrefs_domain_rating": 4.4,
    "ahrefs_rank": 12,
    "primary_keyword_ai_overview_present": false,
    "trends_latest_index": 15,
    "trends_period_avg": 15,
    "trends_momentum_ratio": 15
  },
  "keyword_blueprint": [
    {
      "keyword": "sample_keyword",
      "search_volume": 12,
      "keyword_difficulty": 15,
      "cpc_usd": 49.99,
      "traffic_potential": 12,
      "winnable_for_domain": false,
      "ai_cannibalization_risk": "low"
    }
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Ahrefs Keyword Search Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Ahrefs Domain Authority Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic Domain-Rating vs KD winnability & AI-Overview cannibalization scorer",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R40",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R40-sample-001"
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
    "name": "find_ai_resistant_seo_keyword_gaps",
    "arguments": {
      "domain": "linear.app",
      "keywords": [
        "issue tracking software",
        "sprint planning tool"
      ],
      "country": "us"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
