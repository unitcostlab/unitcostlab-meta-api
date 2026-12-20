# R23: Live LLM Cost-Quality-Latency Pareto Router

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/llm-model-cost-quality-router` · MCP `route_llm_cost_quality_pareto` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when choosing or routing LLM API providers to compute the live cost-quality-latency Pareto frontier. Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). Joins Artificial Analysis pricing/TTFT/speed with LMArena Elo for primary/fallback models and monthly spend. $0.40/call ($0 on errors). Not for running LLM completions, prompt tuning, or GPU sizing.

- **Domain**: AI Engineering & LLM Inference FinOps
- **Built For**: AI engineers, CTOs, FinOps architects, and autonomous agent routers
- **Latency Target**: 4–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/llm-model-cost-quality-router
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/llm-model-cost-quality-router`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/llm-model-cost-quality-router.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `workload` | string | yes | Target LLM production workload profile used to weight intelligence, Elo, speed and token price. |
| `max_blended_usd_per_1m` | number | no | Optional maximum blended $/1M token ceiling (e.g. 3.0) to filter out overpriced frontier models. |
| `min_tokens_per_sec` | number | no | Optional minimum output throughput in tokens/sec (e.g. 80) for real-time UX SLAs. |
| `max_ttft_sec` | number | no | Optional maximum Time-To-First-Token latency in seconds (e.g. 1.5). |
| `min_quality_score` | number | no | Optional minimum workload quality score floor (0–100) so low price never masks sub-threshold models. |
| `monthly_tokens_millions` | number | no | Expected monthly token volume in millions (default 100M) for monthly spend & savings math. |
| `include_cost_per_task` | boolean | no | When true, also pulls Artificial Analysis cost-per-task reasoning-token inflation data. |
| `previous_report_id` | string | no | Optional prior R23 report_id to detect primary model or pricing frontier shifts. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R23 snapshot for this workload. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Artificial Analysis LLM Benchmarks
- LMArena Model Leaderboard
- Artificial Analysis LLM Cost & Latency

### Official, Public & Analytical Sources

- OpenRouter live public model pricing catalog (failover/cross-check)
- Deterministic 3-objective (quality × $/1M × throughput) Pareto frontier solver

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"workload":"coding","max_blended_usd_per_1m":5,"min_tokens_per_sec":60,"monthly_tokens_millions":250}'
```

## Example Input

```json
{
  "workload": "coding",
  "max_blended_usd_per_1m": 5,
  "min_tokens_per_sec": 60,
  "monthly_tokens_millions": 250
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/llm-model-cost-quality-router/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "PARETO_OPTIMAL_FOUND",
  "workload": "coding",
  "summary": "Sanitized illustrative sample: Frontier coding pair delivers 81.4 quality index at $2.10/1M blended tokens, saving an estimated $4,120/month vs highest-priced frontier tier.",
  "recommended_primary": {
    "model": "Sample-Coder-Pro-2.5",
    "provider": "PrimaryCloud AI",
    "quality_score": 81.4,
    "blended_usd_per_1m": 2.1,
    "tokens_per_sec": 118.5,
    "ttft_sec": 0.42,
    "lmarena_elo": 1384,
    "est_monthly_spend_usd": 1470,
    "cost_per_task_usd": 0.0105
  },
  "recommended_fallback": {
    "model": "Sample-Coder-Fast-2.5",
    "provider": "FastServe AI",
    "quality_score": 76.2,
    "blended_usd_per_1m": 0.65,
    "tokens_per_sec": 194,
    "ttft_sec": 0.24,
    "lmarena_elo": 1341,
    "est_monthly_spend_usd": 455,
    "cost_per_task_usd": 0.0033
  },
  "pareto_frontier": [
    {
      "model": "Sample-Coder-Pro-2.5",
      "provider": "PrimaryCloud AI",
      "quality_score": 81.4,
      "blended_usd_per_1m": 2.1,
      "tokens_per_sec": 118.5,
      "ttft_sec": 0.42,
      "lmarena_elo": 1384,
      "est_monthly_spend_usd": 1470
    },
    {
      "model": "Sample-Coder-Fast-2.5",
      "provider": "FastServe AI",
      "quality_score": 76.2,
      "blended_usd_per_1m": 0.65,
      "tokens_per_sec": 194,
      "ttft_sec": 0.24,
      "lmarena_elo": 1341,
      "est_monthly_spend_usd": 455
    }
  ],
  "benchmarks_scanned": {
    "aa_models_parsed": 68,
    "lmarena_models_parsed": 52,
    "sla_eligible_count": 19,
    "estimated_monthly_savings_vs_priciest_usd": 4120
  },
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for live benchmark prices and Elo ranks."
  ],
  "sources": [
    {
      "source": "Artificial Analysis LLM Benchmarks",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "LMArena Chatbot Leaderboard",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "OpenRouter live public model pricing catalog (failover/cross-check)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R23",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 3,
    "sources_total": 3,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R23-sample-001"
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
    "name": "route_llm_cost_quality_pareto",
    "arguments": {
      "workload": "coding",
      "max_blended_usd_per_1m": 5,
      "min_tokens_per_sec": 60,
      "monthly_tokens_millions": 250
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
