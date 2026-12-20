---
name: unitcostlab-prediction-market-alpha-audit
description: "Prediction Market Cross-Venue Arbitrage & Rule Risk Audit — Use before placing Polymarket or Kalshi prediction market trades to check cross-venue arbitrage spread, smart-wallet positioning and UMA rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. Fuses Surf pair spreads, smart money wallets, BlockRun UMA disputes, Gamma rule text and X chatter into an edge and risk verdict. $0.50/call ($0 on errors). Not for crypto spot token prices, sports betting lines, or trade execution."
homepage: https://api.unitcostlab.com/recipes/prediction-market-alpha-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-intel
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/prediction-market-alpha-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/prediction-market-alpha-audit.json
---

# Prediction Market Cross-Venue Arbitrage & Rule Risk Audit

Use before placing Polymarket or Kalshi prediction market trades to check cross-venue arbitrage spread, smart-wallet positioning and UMA rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. Fuses Surf pair spreads, smart money wallets, BlockRun UMA disputes, Gamma rule text and X chatter into an edge and risk verdict. $0.50/call ($0 on errors). Not for crypto spot token prices, sports betting lines, or trade execution.

- **Audience**: Event traders, market makers, x402 trading agents, and quantitative analysts
- **Domain**: Prediction Markets & Event Trading
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–10s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/prediction-market-alpha-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/prediction-market-alpha-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-prediction-market-alpha-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/prediction-market-alpha-audit",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_prediction_market_alpha`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/prediction-market-alpha-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/prediction-market-alpha-audit" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"category":"economics","query":"Fed interest rate cut"}'
```

### Example Input JSON

```json
{
  "category": "economics",
  "query": "Fed interest rate cut"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
