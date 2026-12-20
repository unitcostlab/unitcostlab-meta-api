---
name: unitcostlab-multi-model-brand-share-of-voice
description: "Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI) — Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). Probes five live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots. $0.60/call ($0 on errors). Not for classic SEO backlinks, paid ads, or site crawl checks."
homepage: https://api.unitcostlab.com/recipes/multi-model-brand-share-of-voice
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.60"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/multi-model-brand-share-of-voice
  openapi_url: https://api.unitcostlab.com/openapi/recipes/multi-model-brand-share-of-voice.json
---

# Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)

Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). Probes five live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots. $0.60/call ($0 on errors). Not for classic SEO backlinks, paid ads, or site crawl checks.

- **Audience**: CMOs, GEO growth teams, PR agencies, and category marketing leads
- **Domain**: GEO & Multi-Model AI Search Analytics
- **Pricing**: 60 credits (`$0.60` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 10–28s parallel 5-engine live probe
- **Live Tool Page**: https://api.unitcostlab.com/recipes/multi-model-brand-share-of-voice
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/multi-model-brand-share-of-voice.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-multi-model-brand-share-of-voice": {
      "url": "https://api.unitcostlab.com/mcp/recipes/multi-model-brand-share-of-voice",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `measure_multi_model_ai_brand_sov`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/multi-model-brand-share-of-voice`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/multi-model-brand-share-of-voice" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"prompt":"best cloud data warehouse for enterprise analytics","brand":"Snowflake","brand_domain":"snowflake.com","competitors":["Databricks","BigQuery","Redshift"],"country":"US"}'
```

### Example Input JSON

```json
{
  "prompt": "best cloud data warehouse for enterprise analytics",
  "brand": "Snowflake",
  "brand_domain": "snowflake.com",
  "competitors": [
    "Databricks",
    "BigQuery",
    "Redshift"
  ],
  "country": "US"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
