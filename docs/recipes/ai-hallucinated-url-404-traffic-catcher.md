# R81: LLM Hallucinated-URL 404 Catcher & Semantic Route-Recovery Engine

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/ai-hallucinated-url-404-traffic-catcher` · MCP `capture_llm_hallucinated_dead_urls_and_competitor_slugs` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when finding brand URLs hallucinated by ChatGPT or Gemini that hit 404 to recover AI-referral traffic via safe 301 rules. Requires brand_domain and brand_name (optional known_live_routes). Returns cited URL survival rate, dead 404 slugs, Next.js/Cloudflare 301 rules, and fabricated-claim disclosure gate. $0.25/call ($0 on errors). AI-cited URL 404 recovery & disclosure routing only; not full brand SOV tracking.

- **Domain**: GEO / AI-Search Referral Traffic Recovery & Honest Capability Disclosure Routing
- **Built For**: Growth engineers, SaaS founders, and SEO teams catching ChatGPT/Gemini fabricated 404 URLs and routing AI referrals safely without false compliance claims
- **Latency Target**: 6–22s live ChatGPT + Gemini URL extraction × live HTTP 404 probe × semantic 301 mapping
- **Portal Page**: https://api.unitcostlab.com/recipes/ai-hallucinated-url-404-traffic-catcher
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/ai-hallucinated-url-404-traffic-catcher`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/ai-hallucinated-url-404-traffic-catcher.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_domain` | string | yes | Brand root domain to catch AI-hallucinated 404 URLs on (e.g. "unitcostlab.com"). |
| `brand_name` | string | yes | Brand or product name queried in ChatGPT and Gemini (e.g. "UnitCostLab"). |
| `probe_prompts` | array | no | Optional 1-2 commercial/documentation prompts to trigger AI URL citations. |
| `known_live_routes` | array | no | Optional known valid live routes on brand_domain (e.g. ["/pricing#calculator", "/docs", "/security"]). |
| `unsupported_claims_or_certs` | array | no | Optional compliance certifications or features the product explicitly does NOT possess (e.g. ["hipaa", "fedramp"]). |
| `country` | string | no | 2-letter ISO country code for AI search geo context (default US). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- ChatGPT Live Answer
- Google Gemini Live Answer
- Live HTTP Status & On-Page Probe

### Official, Public & Analytical Sources

- Direct HTTP Status & Sitemap Route Probe

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/ai-hallucinated-url-404-traffic-catcher \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_domain":"unitcostlab.com","brand_name":"UnitCostLab","known_live_routes":["/pricing#calculator","/docs","/security"],"country":"US"}'
```

## Example Input

```json
{
  "brand_domain": "unitcostlab.com",
  "brand_name": "UnitCostLab",
  "known_live_routes": [
    "/pricing#calculator",
    "/docs",
    "/security"
  ],
  "country": "US"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/ai-hallucinated-url-404-traffic-catcher/sample`). Run a live call for real-time market values.

```json
{
  "brand_domain": "unitcostlab.com",
  "brand_name": "UnitCostLab",
  "verdict": "HONEST_DISCLOSURE_GATE_REQUIRED",
  "hard_veto_triggered": false,
  "hard_veto_code": "HONEST_CAPABILITY_DISCLOSURE_GATE",
  "url_health_summary": {
    "total_brand_urls_cited": 12,
    "live_200_count": 12,
    "hallucinated_404_count": 12,
    "transient_or_blocked_count": 12,
    "live_survival_rate_pct": 24.5,
    "fabricated_claim_urls_blocked": 12
  },
  "probed_urls": [
    {
      "url": "https://example.com/public-evidence",
      "path": "sample_path",
      "cited_by_models": [
        "chatgpt"
      ],
      "http_status": 12,
      "classification": "LIVE_200",
      "fabricated_compliance_or_feature_risk": false,
      "recommended_destination": "sample_recommended_destination",
      "match_confidence": 15,
      "routing_policy": "KEEP_LIVE"
    }
  ],
  "competitor_urls_cited_instead": [
    "https://example.com/public-evidence"
  ],
  "edge_redirect_rules": {
    "nextjs_redirects": [
      {
        "source": "sample_source",
        "destination": "sample_destination",
        "permanent": false
      }
    ],
    "cloudflare_redirects": [
      "sample_cloudflare_redirects_0"
    ]
  },
  "verdict_rationale": "sample_verdict_rationale",
  "recommended_actions": [
    "sample_recommended_actions_0"
  ],
  "sources": [
    {
      "source": "ChatGPT Live Answer",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Gemini Live Answer",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Direct HTTP Status & Sitemap Route Probe",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R81",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R81-sample-001"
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
    "name": "capture_llm_hallucinated_dead_urls_and_competitor_slugs",
    "arguments": {
      "brand_domain": "unitcostlab.com",
      "brand_name": "UnitCostLab",
      "known_live_routes": [
        "/pricing#calculator",
        "/docs",
        "/security"
      ],
      "country": "US"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
