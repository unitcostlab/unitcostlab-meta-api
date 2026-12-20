# R27: Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/multi-model-brand-share-of-voice` · MCP `measure_multi_model_ai_brand_sov` · **60 credits (`$0.60`)** · Upstream Cost Cap `$0.1200` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). Probes 4 live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots. $0.60/call ($0 on errors). Not for classic SEO backlinks, paid ads, or site crawl checks.

- **Domain**: GEO & Multi-Model AI Search Analytics
- **Built For**: CMOs, GEO growth teams, PR agencies, and category marketing leads
- **Latency Target**: 10–28s parallel 4-engine live probe
- **Portal Page**: https://api.unitcostlab.com/recipes/multi-model-brand-share-of-voice
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/multi-model-brand-share-of-voice`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/multi-model-brand-share-of-voice.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `prompt` | string | yes | Commercial buyer-intent question to test across 4 AI answer engines (e.g. "best warehouse WMS for mid-market 3PL"). |
| `brand` | string | yes | Target brand name to measure Share-of-Voice in AI answers (e.g. "ShipBob"). |
| `brand_domain` | string | yes | Target brand root domain to verify citation URLs across engines (e.g. "shipbob.com"). |
| `competitors` | array | no | Optional list of up to 4 competitor brand names to benchmark AI answer share-of-voice against. |
| `country` | string | no | Uppercase ISO-3166 alpha-2 country code for logged-out consumer AI queries (default "US"). |
| `include_google_aio` | boolean | no | When true (default), also probes live Google AI Overview via LiteScrape alongside the 4 conversational AI engines (ChatGPT, Gemini, Google AI Mode, Bing AI Mode) for cross-provider verification. |

## Monid Ingredients

The recipe can use these sources when enabled. A missing required feed returns HTTP 503 at zero charge. Check the source receipts on each successful result.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `chatgpt_ask` | `cloro:/chatgpt/ask` | Required | `$0.004` | `default` | Live ChatGPT search answer text, brand mentions & cited URLs via Cloro |
| `gemini_ask` | `cloro:/gemini/ask` | Required | `$0.0024` | `default` | Live Gemini consumer-app answer, citation pills, cited sources and searched pages for GEO brand audits |
| `google_ai_mode` | `cloro:/google/ai-mode` | Required | `$0.0024` | `default` | Live Google AI Mode answer, cited sources, citation pills and inline product recommendations |
| `bing_ai_mode` | `cloro:/bing/ai-mode` | Required | `$0.0024` | `default` | Live Bing AI Mode answer and source citations for cross-engine AI share-of-voice tracking |
| `google_ai_overview` | `litescrape:/google/ai-overview` | Required | `$0.00015` | `default` | Google AI Overview synthesized answer text & cited sources |

## Free Official Feeds & Local Engines

- Cross-engine brand mention, citation attribution & competitor SOV matrix

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/multi-model-brand-share-of-voice \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"prompt":"best cloud data warehouse for enterprise analytics","brand":"Snowflake","brand_domain":"snowflake.com","competitors":["Databricks","BigQuery","Redshift"],"country":"US"}'
```

## Example Input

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

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "measure_multi_model_ai_brand_sov",
    "arguments": {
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
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **60 credits** (`$0.60` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1200`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
