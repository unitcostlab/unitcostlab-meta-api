---
name: unitcostlab-geo-ai-search-visibility
description: "Live Google SERP, AI Overview & ChatGPT GEO Visibility — Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Separates search hits, mentions and citations across Google and ChatGPT, with a 0–100 GEO score. $0.25/call ($0 on errors). Incomplete required probes return HTTP 503 with no charge."
homepage: https://api.unitcostlab.com/recipes/geo-ai-search-visibility
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility
  openapi_url: https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json
---

# Live Google SERP, AI Overview & ChatGPT GEO Visibility

Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Separates search hits, mentions and citations across Google and ChatGPT, with a 0–100 GEO score. $0.25/call ($0 on errors). Incomplete required probes return HTTP 503 with no charge.

- **Audience**: Growth teams, SEO/GEO agencies, SaaS marketers & brand visibility monitors
- **Domain**: GEO / AI Search Optimization & SEO Intelligence
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–9s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/geo-ai-search-visibility
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-geo-ai-search-visibility": {
      "url": "https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `measure_geo_ai_search_visibility`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/geo-ai-search-visibility`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"brand_domain":"linear.app","queries":["best issue tracker for software teams","jira alternatives for startups"],"brand_aliases":["Linear"],"country":"US","check_site_crawler_access":true}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
