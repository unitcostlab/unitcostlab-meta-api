# R40: AI-Resistant High-Value SEO Keyword Gap Blueprint

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/seo-content-moat-keyword-gap` · MCP `find_ai_resistant_seo_keyword_gaps` · **55 credits (`$0.55`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `ahrefs_keywords_overview` | `ahrefs:/keywords-explorer/overview` | Required | `$0.02709` | `default` | Ahrefs Keywords Explorer metrics (volume, KD, traffic potential, intent, CPC) for <=3 target keywords |
| `ahrefs_domain_rating` | `ahrefs:/site-explorer/domain-rating` | Required | `$0.00129` | `default` | Ahrefs Domain Rating (0-100) and global link-authority rank for a target domain |
| `google_ai_overview` | `litescrape:/google/ai-overview` | Required | `$0.00015` | `default` | Google AI Overview synthesized answer text & cited sources |
| `google_trends_interest` | `everyinfra:/google_trends/interest_over_time` | Required | `$0.008806` | `default` | Google Trends 0-100 interest-over-time series for 1-5 keywords with country and time_window targeting |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
