---
name: unitcostlab-ai-hallucinated-url-404-traffic-catcher
description: "LLM Hallucinated-URL 404 Catcher & Semantic Route-Recovery Engine — Use when finding brand URLs hallucinated by ChatGPT or Gemini that hit 404 to recover AI-referral traffic via safe 301 rules. Requires brand_domain and brand_name (optional known_live_routes). Returns cited URL survival rate, dead 404 slugs, Next.js/Cloudflare 301 rules, and fabricated-claim disclosure gate. $0.25/call ($0 on errors). AI-cited URL 404 recovery & disclosure routing only; not full brand SOV tracking."
homepage: https://api.unitcostlab.com/recipes/ai-hallucinated-url-404-traffic-catcher
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/ai-hallucinated-url-404-traffic-catcher
  openapi_url: https://api.unitcostlab.com/openapi/recipes/ai-hallucinated-url-404-traffic-catcher.json
---

# LLM Hallucinated-URL 404 Catcher & Semantic Route-Recovery Engine

Use when finding brand URLs hallucinated by ChatGPT or Gemini that hit 404 to recover AI-referral traffic via safe 301 rules. Requires brand_domain and brand_name (optional known_live_routes). Returns cited URL survival rate, dead 404 slugs, Next.js/Cloudflare 301 rules, and fabricated-claim disclosure gate. $0.25/call ($0 on errors). AI-cited URL 404 recovery & disclosure routing only; not full brand SOV tracking.

- **Audience**: Growth engineers, SaaS founders, and SEO teams catching ChatGPT/Gemini fabricated 404 URLs and routing AI referrals safely without false compliance claims
- **Domain**: GEO / AI-Search Referral Traffic Recovery & Honest Capability Disclosure Routing
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–22s live ChatGPT + Gemini URL extraction × live HTTP 404 probe × semantic 301 mapping
- **Live Tool Page**: https://api.unitcostlab.com/recipes/ai-hallucinated-url-404-traffic-catcher
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/ai-hallucinated-url-404-traffic-catcher.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-ai-hallucinated-url-404-traffic-catcher": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ai-hallucinated-url-404-traffic-catcher",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `capture_llm_hallucinated_dead_urls_and_competitor_slugs`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ai-hallucinated-url-404-traffic-catcher`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/ai-hallucinated-url-404-traffic-catcher" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"brand_domain":"unitcostlab.com","brand_name":"UnitCostLab","known_live_routes":["/pricing#calculator","/docs","/security"],"country":"US"}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
