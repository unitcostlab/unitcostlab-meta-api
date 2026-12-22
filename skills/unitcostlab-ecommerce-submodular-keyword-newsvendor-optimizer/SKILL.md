---
name: unitcostlab-ecommerce-submodular-keyword-newsvendor-optimizer
description: "Amazon Submodular PPC Keyword Portfolio & Newsvendor Replenishment Optimizer — Use when deduplicating overlapping Amazon PPC keywords under an ad budget and solving Newsvendor critical-fractile Q* restock quantity. Requires asin and unit_landed_cost_usd (optional ppc_budget_usd, demand_cv_pct). Returns live BuyBox net margin, Newsvendor optimal order Q* (0 if unprofitable), and submodular deduplicated PPC keywords. $0.55/call ($0 on errors). PPC keyword deduplication and Newsvendor Q* math only; not live ad bidding."
homepage: https://api.unitcostlab.com/recipes/ecommerce-submodular-keyword-newsvendor-optimizer
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer
  openapi_url: https://api.unitcostlab.com/openapi/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.json
---

# Amazon Submodular PPC Keyword Portfolio & Newsvendor Replenishment Optimizer

Use when deduplicating overlapping Amazon PPC keywords under an ad budget and solving Newsvendor critical-fractile Q* restock quantity. Requires asin and unit_landed_cost_usd (optional ppc_budget_usd, demand_cv_pct). Returns live BuyBox net margin, Newsvendor optimal order Q* (0 if unprofitable), and submodular deduplicated PPC keywords. $0.55/call ($0 on errors). PPC keyword deduplication and Newsvendor Q* math only; not live ad bidding.

- **Audience**: Amazon FBA operators, marketplace brands, and e-commerce inventory planners eliminating PPC overlap and stockout/overstock losses
- **Domain**: E-Commerce Unit Economics, PPC Deduplication & Replenishment Math
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 6–26s live Amazon product/offers × competitor ASINs × keyword intersections × bulk search volume
- **Live Tool Page**: https://api.unitcostlab.com/recipes/ecommerce-submodular-keyword-newsvendor-optimizer
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-ecommerce-submodular-keyword-newsvendor-optimizer": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `optimize_amazon_keywords_and_inventory`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"asin":"B00006JSUA","unit_landed_cost_usd":7.5,"ppc_budget_usd":2500,"forecast_monthly_demand_units":500,"demand_cv_pct":35}'
```

### Example Input JSON

```json
{
  "asin": "B00006JSUA",
  "unit_landed_cost_usd": 7.5,
  "ppc_budget_usd": 2500,
  "forecast_monthly_demand_units": 500,
  "demand_cv_pct": 35
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
