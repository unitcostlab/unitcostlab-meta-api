---
name: unitcostlab-llm-model-cost-quality-router
description: "Live LLM Cost-Quality-Latency Pareto Router — Use when choosing or routing LLM API providers to compute the live cost-quality-latency Pareto frontier. Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). Joins Artificial Analysis pricing/TTFT/speed with LMArena Elo for primary/fallback models and monthly spend. $0.40/call ($0 on errors). Not for running LLM completions, prompt tuning, or GPU sizing."
homepage: https://api.unitcostlab.com/recipes/llm-model-cost-quality-router
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/llm-model-cost-quality-router
  openapi_url: https://api.unitcostlab.com/openapi/recipes/llm-model-cost-quality-router.json
---

# Live LLM Cost-Quality-Latency Pareto Router

Use when choosing or routing LLM API providers to compute the live cost-quality-latency Pareto frontier. Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use). Joins Artificial Analysis pricing/TTFT/speed with LMArena Elo for primary/fallback models and monthly spend. $0.40/call ($0 on errors). Not for running LLM completions, prompt tuning, or GPU sizing.

- **Audience**: AI engineers, CTOs, FinOps architects, and autonomous agent routers
- **Domain**: AI Engineering & LLM Inference FinOps
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/llm-model-cost-quality-router
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/llm-model-cost-quality-router.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-llm-model-cost-quality-router": {
      "url": "https://api.unitcostlab.com/mcp/recipes/llm-model-cost-quality-router",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `route_llm_cost_quality_pareto`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/llm-model-cost-quality-router`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/llm-model-cost-quality-router" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"workload":"coding","max_blended_usd_per_1m":5,"min_tokens_per_sec":60,"monthly_tokens_millions":250}'
```

### Example Input JSON

```json
{
  "workload": "coding",
  "max_blended_usd_per_1m": 5,
  "min_tokens_per_sec": 60,
  "monthly_tokens_millions": 250
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
