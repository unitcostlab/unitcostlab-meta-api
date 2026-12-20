# R23: Live LLM Cost-Quality-Latency Pareto Router

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/llm-model-cost-quality-router` · MCP `route_llm_cost_quality_pareto` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0850` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `aa_llm_leaderboard` | `artificial-analysis:/get_llm_providers_leaderboard` | Required | `$0.01` | `default` | Artificial Analysis live LLM API provider leaderboard: intelligence, token pricing, tokens/sec and TTFT |
| `lmarena_coding_models` | `lmarena:/get_best_coding_models` | Required | `$0.01` | `default` | LMArena Code Arena & Text Arena Elo leaderboard snapshot for blind human-preference quality calibration |
| `aa_cost_per_task` | `artificial-analysis:/get_cost_per_task` | Optional | `$0.05` | `default` | Artificial Analysis per-model Intelligence Index vs Cost-Per-Task, reasoning token overhead and E2E latency |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0850`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
