---
name: unitcostlab-prediction-market-convex-arb-depth
description: "Prediction Market Cross-Venue No-Arbitrage Convex Hull & CLOB Depth Audit — Use before executing Polymarket–Kalshi arbitrage to walk live CLOB depth, check UMA disputes, and hard-veto resolution traps. Requires query (optional target_stake_usd, kalshi_market_ticker, category). Returns executable net edge in bps, max fill depth, resolution equivalence veto, and tolerance-stack drag. $0.75/call ($0 on errors). Cross-venue arbitrage execution audit only; not forecasting or investment advice."
homepage: https://api.unitcostlab.com/recipes/prediction-market-convex-arb-depth
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/prediction-market-convex-arb-depth
  openapi_url: https://api.unitcostlab.com/openapi/recipes/prediction-market-convex-arb-depth.json
---

# Prediction Market Cross-Venue No-Arbitrage Convex Hull & CLOB Depth Audit

Use before executing Polymarket–Kalshi arbitrage to walk live CLOB depth, check UMA disputes, and hard-veto resolution traps. Requires query (optional target_stake_usd, kalshi_market_ticker, category). Returns executable net edge in bps, max fill depth, resolution equivalence veto, and tolerance-stack drag. $0.75/call ($0 on errors). Cross-venue arbitrage execution audit only; not forecasting or investment advice.

- **Audience**: Event-driven quant traders and prediction-market desks auditing Polymarket–Kalshi spreads for real net depth and resolution traps
- **Domain**: Prediction Markets Microstructure & Cross-Venue Arbitrage Verification
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live Polymarket CLOB × Kalshi markets × cross-venue pairs × UMA disputes
- **Live Tool Page**: https://api.unitcostlab.com/recipes/prediction-market-convex-arb-depth
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/prediction-market-convex-arb-depth.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-prediction-market-convex-arb-depth": {
      "url": "https://api.unitcostlab.com/mcp/recipes/prediction-market-convex-arb-depth",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_prediction_market_convex_arb`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/prediction-market-convex-arb-depth`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/prediction-market-convex-arb-depth" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"query":"Fed rate cut","target_stake_usd":2500,"category":"macro"}'
```

### Example Input JSON

```json
{
  "query": "Fed rate cut",
  "target_stake_usd": 2500,
  "category": "macro"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
