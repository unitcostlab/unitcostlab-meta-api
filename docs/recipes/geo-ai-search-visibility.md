# R04: Live Google SERP, AI Overview & ChatGPT GEO Visibility

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/geo-ai-search-visibility` · MCP `measure_geo_ai_search_visibility` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Separates search hits, mentions and citations across Google and ChatGPT, with a 0–100 GEO score. $0.25/call ($0 on errors). Incomplete required probes return HTTP 503 with no charge.

- **Domain**: GEO / AI Search Optimization & SEO Intelligence
- **Built For**: Growth teams, SEO/GEO agencies, SaaS marketers & brand visibility monitors
- **Latency Target**: 4–9s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/geo-ai-search-visibility
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_domain` | string | yes | Target brand root domain to measure in Google organic, Google AI Overview, and ChatGPT Search (e.g. "linear.app"). |
| `queries` | array | yes | 1 to 3 high-intent buyer search queries to probe live across Google SERP, AI Overview, and ChatGPT. |
| `brand_aliases` | array | no | Optional brand name aliases or product names (e.g. ["Linear", "Linear App"]) used for text mention matching. |
| `country` | string | no | Two-letter ISO country code for Google and ChatGPT localization (default: US). |
| `check_site_crawler_access` | boolean | no | Set true to fetch live https://<brand_domain>/robots.txt and /llms.txt and flag blocked AI crawlers. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Search Results
- Google AI Overview
- ChatGPT Live Answer

### Official, Public & Analytical Sources

- Live Public robots.txt AI-Crawler Audit
- Live Public llms.txt Presence Check

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_domain":"linear.app","queries":["best issue tracker for software teams","jira alternatives for startups"],"brand_aliases":["Linear"],"country":"US","check_site_crawler_access":true}'
```

## Example Input

```json
{
  "brand_domain": "linear.app",
  "queries": [
    "best issue tracker for software teams",
    "jira alternatives for startups"
  ],
  "brand_aliases": [
    "Linear"
  ],
  "country": "US",
  "check_site_crawler_access": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/geo-ai-search-visibility/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "CRAWLER_BLOCKED",
  "summary": "Illustrative sanitized R04 (R04 GEO & AI Search Visibility) sample report. Call /v1/recipes/geo-ai-search-visibility for live data.",
  "geo_score_0_to_100": 72,
  "brand": {
    "domain": "example.com",
    "aliases_checked": [
      "sample_aliases_checked_0"
    ],
    "country": "US"
  },
  "query_matrix": [
    {
      "query": "sample_query",
      "google_organic_rank": 12,
      "google_ai_overview_present": false,
      "google_ai_overview_cited": false,
      "chatgpt_mentioned": false,
      "chatgpt_cited": false,
      "chatgpt_in_search_results": false,
      "top_cited_competitors": [
        "sample_top_cited_competitors_0"
      ]
    }
  ],
  "top_competing_cited_domains": [
    {
      "domain": "example.com",
      "citations": 12
    }
  ],
  "crawler_readiness": {
    "checked": false,
    "robots_txt_status": 12,
    "llms_txt_present": false,
    "blocked_ai_crawlers": [
      "sample_blocked_ai_crawlers_0"
    ]
  },
  "prioritized_fixes": [
    "sample_prioritized_fixes_0"
  ],
  "coverage_gaps": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Google Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google AI Overview",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Live Public robots.txt AI-Crawler Audit",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R04",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R04-sample-001"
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
    "name": "measure_geo_ai_search_visibility",
    "arguments": {
      "brand_domain": "linear.app",
      "queries": [
        "best issue tracker for software teams",
        "jira alternatives for startups"
      ],
      "brand_aliases": [
        "Linear"
      ],
      "country": "US",
      "check_site_crawler_access": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
