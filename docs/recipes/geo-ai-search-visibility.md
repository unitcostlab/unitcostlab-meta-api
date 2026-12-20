# R04: Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/geo-ai-search-visibility` · MCP `measure_geo_ai_search_visibility` · **25 credits (`$0.25`)** · Upstream Cost Cap `$0.0250` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `google_search` | `litescrape:/google/search` | Required | `$0.00015` | `default` | Google organic SERP top results & rank positions |
| `google_ai_overview` | `litescrape:/google/ai-overview` | Required | `$0.00015` | `default` | Google AI Overview synthesized answer text & cited sources |
| `chatgpt_ask` | `cloro:/chatgpt/ask` | Required | `$0.004` | `default` | Live ChatGPT search answer text, brand mentions & cited URLs via Cloro |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0250`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
