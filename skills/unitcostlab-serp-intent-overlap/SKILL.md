---
name: unitcostlab-serp-intent-overlap
description: "SERP Intent Overlap & Keyword Merge vs. Split Clustering API — Use when planning SEO pages for 2–15 keywords by comparing SERP URL/host overlap to decide merge-vs-split architecture and avoid cannibalization. Supply 2–15 keyword SERP result lists (plus optional site_domain and page clicks). Returns decision.action, validated page clusters, and held_keywords flagging conflicting rankings. $0.04/call ($0 on errors). Offline deterministic clustering unless web_check requests 2–4 queries."
homepage: https://api.unitcostlab.com/tools/serp-intent-overlap
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: ecommerce-intel
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/serp-intent-overlap
  openapi_url: https://api.unitcostlab.com/openapi/serp-intent-overlap.json
---

# SERP Intent Overlap & Keyword Merge vs. Split Clustering API

Use when planning SEO pages for 2–15 keywords by comparing SERP URL/host overlap to decide merge-vs-split architecture and avoid cannibalization. Supply 2–15 keyword SERP result lists (plus optional site_domain and page clicks). Returns decision.action, validated page clusters, and held_keywords flagging conflicting rankings. $0.04/call ($0 on errors). Offline deterministic clustering unless web_check requests 2–4 queries.

- **Audience**: SEO platforms, programmatic content pipelines & growth marketing agents
- **Domain**: SEO Architecture & Content Operations
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <15ms offline / optional web comparison subject to provider latency
- **Live Tool Page**: https://api.unitcostlab.com/tools/serp-intent-overlap
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/serp-intent-overlap.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-serp-intent-overlap": {
      "url": "https://api.unitcostlab.com/mcp/serp-intent-overlap",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `analyze_serp_intent_overlap`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/serp-intent-overlap`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/serp-intent-overlap" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"merge_threshold":0.35,"split_threshold":0.1,"min_urls_per_query":5,"queries":[{"keyword":"china to us tariff calculator","urls":["https://hts.usitc.gov/search?utm_source=google","https://api.unitcostlab.com/tools/cn-us-landed-cost","https://www.trade.gov/tariff-tools","https://www.cbp.gov/trade/programs-administration/determining-duty-rates","https://www.flexport.com/glossary/landed-cost/","https://www.shopify.com/blog/landed-cost"]},{"keyword":"import duty calculator china to usa","urls":["https://hts.usitc.gov/search","https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123","https://www.trade.gov/tariff-tools","https://www.cbp.gov/trade/programs-administration/determining-duty-rates","https://www.simplyduty.com/import-calculator/","https://www.freightos.com/freight-resources/customs-duty-calculator/"]},{"keyword":"amazon fba box size limits 2026","urls":["https://sellercentral.amazon.com/help/hub/reference/G201105770","https://api.unitcostlab.com/tools/packaging-fee-cliff","https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page","https://www.fedex.com/en-us/shipping/rate-changes.html","https://www.junglescout.com/resources/articles/amazon-fba-fees/","https://www.helium10.com/blog/amazon-fba-size-tiers/"]}]}'
```

### Example Input JSON

```json
{
  "merge_threshold": 0.35,
  "split_threshold": 0.1,
  "min_urls_per_query": 5,
  "queries": [
    {
      "keyword": "china to us tariff calculator",
      "urls": [
        "https://hts.usitc.gov/search?utm_source=google",
        "https://api.unitcostlab.com/tools/cn-us-landed-cost",
        "https://www.trade.gov/tariff-tools",
        "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
        "https://www.flexport.com/glossary/landed-cost/",
        "https://www.shopify.com/blog/landed-cost"
      ]
    },
    {
      "keyword": "import duty calculator china to usa",
      "urls": [
        "https://hts.usitc.gov/search",
        "https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123",
        "https://www.trade.gov/tariff-tools",
        "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
        "https://www.simplyduty.com/import-calculator/",
        "https://www.freightos.com/freight-resources/customs-duty-calculator/"
      ]
    },
    {
      "keyword": "amazon fba box size limits 2026",
      "urls": [
        "https://sellercentral.amazon.com/help/hub/reference/G201105770",
        "https://api.unitcostlab.com/tools/packaging-fee-cliff",
        "https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page",
        "https://www.fedex.com/en-us/shipping/rate-changes.html",
        "https://www.junglescout.com/resources/articles/amazon-fba-fees/",
        "https://www.helium10.com/blog/amazon-fba-size-tiers/"
      ]
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
