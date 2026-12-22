# UnitCostLab — Prediction Market Cross-Venue No-Arbitrage Convex Hull & CLOB Depth Audit (Remote MCP Server)

Use before executing Polymarket–Kalshi arbitrage to walk live CLOB depth, check UMA disputes, and hard-veto resolution traps. Requires query (optional target_stake_usd, kalshi_market_ticker, category). Returns executable net edge in bps, max fill depth, resolution equivalence veto, and tolerance-stack drag. $0.75/call ($0 on errors). Cross-venue arbitrage execution audit only; not forecasting or investment advice.

Polymarket CLOB × Kalshi markets × UMA disputes & net Dutch-book audit — $0.75/call.

- **MCP Tool Name**: `audit_prediction_market_convex_arb`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/prediction-market-convex-arb-depth`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/prediction-market-convex-arb-depth`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/prediction-market-convex-arb-depth.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/prediction-market-convex-arb-depth`
- **Category**: Market, Pricing & Business Identity (`Prediction Markets Microstructure & Cross-Venue Arbitrage Verification`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-prediction-market-convex-arb-depth": {
      "url": "https://api.unitcostlab.com/mcp/recipes/prediction-market-convex-arb-depth",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `query` *(required)* — Prediction-market event topic or title keywords to match across Polymarket and Kalshi (e.g. "Fed rate cut", "Bitcoin 100k").
- `target_stake_usd` — Intended capital stake per arbitrage package in USD used to walk live orderbook depth and estimate slippage (default 2500).
- `polymarket_condition_id` — Optional exact Polymarket condition_id to pin a specific binary contract.
- `kalshi_market_ticker` — Optional exact Kalshi market ticker (e.g. "KXFED-26JUN") to pin the cross-venue leg.
- `category` — Optional category filter (e.g. "macro", "crypto", "politics", "sports").
- `polymarket_fee_bps` — Polymarket all-in taker/settlement fee assumption in bps (default 200).
- `kalshi_fee_bps` — Kalshi all-in taker/settlement fee assumption in bps (default 150).
- `include_x_catalyst` — Optional flag to query live X/Twitter chatter around the event for late-breaking settlement risk.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/prediction-market-convex-arb-depth \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"query":"Fed rate cut","target_stake_usd":2500,"category":"macro"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/prediction-market-convex-arb-depth
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/prediction-market-convex-arb-depth.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-prediction-market-convex-arb-depth
