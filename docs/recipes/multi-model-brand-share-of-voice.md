# R27: Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/multi-model-brand-share-of-voice` · MCP `measure_multi_model_ai_brand_sov` · **60 credits (`$0.60`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). Probes five live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots. $0.60/call ($0 on errors). Not for classic SEO backlinks, paid ads, or site crawl checks.

- **Domain**: GEO & Multi-Model AI Search Analytics
- **Built For**: CMOs, GEO growth teams, PR agencies, and category marketing leads
- **Latency Target**: 10–28s parallel 5-engine live probe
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
| `include_google_aio` | boolean | no | Omit or pass true. Google AI Overview supplies the second independent provider required for this comparison. |
| `previous_report_id` | string | no | Optional prior R27 report_id to measure share-of-voice and citation deltas across AI engines. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R27 snapshot for this brand and prompt. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- ChatGPT Live Answer
- Google Gemini Live Answer
- Google AI Mode Live Answer
- Bing Copilot / AI Search Answer
- Google AI Overview

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/multi-model-brand-share-of-voice/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "DOMINANT_AI_SOV",
  "brand": "Snowflake",
  "prompt": "best cloud data warehouse for enterprise analytics",
  "summary": "Sanitized illustrative sample: Brand mentioned on 4/5 live AI engines (80.0%) and directly cited on 3/5 (60.0%); primary blind spot is Bing AI Mode where Databricks leads.",
  "share_of_voice": {
    "engines_checked": 5,
    "engines_mentioning_brand": 4,
    "engines_citing_domain": 3,
    "brand_mention_rate_pct": 80,
    "brand_citation_rate_pct": 60,
    "top_competitor_by_mentions": "Databricks",
    "top_competitor_engine_count": 5
  },
  "engine_matrix": [
    {
      "engine": "chatgpt",
      "available": true,
      "brand_mentioned": true,
      "brand_domain_cited": true,
      "total_citations": 6,
      "competitors_mentioned": [
        "Databricks",
        "BigQuery"
      ]
    },
    {
      "engine": "gemini",
      "available": true,
      "brand_mentioned": true,
      "brand_domain_cited": true,
      "total_citations": 5,
      "competitors_mentioned": [
        "BigQuery",
        "Databricks"
      ]
    },
    {
      "engine": "bing_ai_mode",
      "available": true,
      "brand_mentioned": false,
      "brand_domain_cited": false,
      "total_citations": 4,
      "competitors_mentioned": [
        "Databricks",
        "Microsoft Fabric"
      ]
    }
  ],
  "blind_spot_engines": [
    "bing_ai_mode"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for real-time cross-engine citations."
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
      "source": "Google AI Mode",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Bing AI Mode",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R27",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R27-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
