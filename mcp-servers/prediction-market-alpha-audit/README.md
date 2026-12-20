# UnitCostLab — Prediction Market Cross-Venue Arbitrage & Rule Risk Audit (Remote MCP Server)

Use before placing Polymarket or Kalshi prediction market trades to check cross-venue arbitrage spread, smart-wallet positioning and UMA rule traps. Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query. Fuses Surf pair spreads, smart money wallets, BlockRun UMA disputes, Gamma rule text and X chatter into an edge and risk verdict. $0.50/call ($0 on errors). Not for crypto spot token prices, sports betting lines, or trade execution.

Polymarket × Kalshi spread, smart money & UMA rule-trap audit — $0.50/call ($0 on errors).

- **MCP Tool Name**: `audit_prediction_market_alpha`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/prediction-market-alpha-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/prediction-market-alpha-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/prediction-market-alpha-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/prediction-market-alpha-audit`
- **Category**: Market, Pricing & Business Identity (`Prediction Markets & Event Trading`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-prediction-market-alpha-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/prediction-market-alpha-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `market_slug` — Optional Polymarket market slug (e.g. "fed-rate-cut-in-march-2026") for exact market & resolution rule lookup.
- `polymarket_condition_id` — Optional Polymarket condition_id for exact Polymarket-Kalshi pair and smart-wallet positioning lookup.
- `kalshi_market_ticker` — Optional Kalshi market ticker for cross-venue spread matching.
- `category` — Optional prediction market category to scan highest-spread active cross-venue pairs.
- `query` — Optional event keyword for live X (Twitter) ground-truth chatter and UMA dispute matching.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/prediction-market-alpha-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"category":"economics","query":"Fed interest rate cut"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/prediction-market-alpha-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/prediction-market-alpha-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-prediction-market-alpha-audit
