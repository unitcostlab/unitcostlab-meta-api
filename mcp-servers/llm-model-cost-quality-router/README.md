# UnitCostLab — Live LLM Cost-Quality-Latency Pareto Router (Remote MCP Server)

Use when choosing or routing LLM API providers to compute the live cost-quality-latency Pareto frontier. Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). Joins Artificial Analysis pricing/TTFT/speed with LMArena Elo for primary/fallback models and monthly spend. $0.40/call ($0 on errors). Not for running LLM completions, prompt tuning, or GPU sizing.

Artificial Analysis × LMArena live LLM Pareto routing & FinOps savings — $0.40/call ($0 on errors).

- **MCP Tool Name**: `route_llm_cost_quality_pareto`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/llm-model-cost-quality-router`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/llm-model-cost-quality-router.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/llm-model-cost-quality-router`
- **Category**: Software, Mobile & Research (`AI Engineering & LLM Inference FinOps`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-llm-model-cost-quality-router": {
      "url": "https://api.unitcostlab.com/mcp/recipes/llm-model-cost-quality-router",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `workload` *(required)* — Target LLM production workload profile used to weight intelligence, Elo, speed and token price.
- `max_blended_usd_per_1m` — Optional maximum blended $/1M token ceiling (e.g. 3.0) to filter out overpriced frontier models.
- `min_tokens_per_sec` — Optional minimum output throughput in tokens/sec (e.g. 80) for real-time UX SLAs.
- `max_ttft_sec` — Optional maximum Time-To-First-Token latency in seconds (e.g. 1.5).
- `min_quality_score` — Optional minimum workload quality score floor (0–100) so low price never masks sub-threshold models.
- `monthly_tokens_millions` — Expected monthly token volume in millions (default 100M) for monthly spend & savings math.
- `include_cost_per_task` — When true, also pulls Artificial Analysis cost-per-task reasoning-token inflation data.
- `previous_report_id` — Optional prior R23 report_id to detect primary model or pricing frontier shifts.
- `compare_previous` — When true, automatically compares against the latest cached R23 snapshot for this workload.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"workload":"coding","max_blended_usd_per_1m":5,"min_tokens_per_sec":60,"monthly_tokens_millions":250}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/llm-model-cost-quality-router
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/llm-model-cost-quality-router.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-llm-model-cost-quality-router
