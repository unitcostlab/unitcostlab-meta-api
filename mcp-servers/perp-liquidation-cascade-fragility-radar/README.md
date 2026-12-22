# UnitCostLab — Perpetual Futures Liquidation Cascade & Market Fragility Radar (Remote MCP Server)

Use before sizing perpetual futures leverage to detect funding CUSUM drift, critical slowing down, thin orderbooks, and venue fragility. Requires symbol (optional quote_asset, primary_exchange, time_range). Returns fragility state, orderbook depth vs liquidations, funding CUSUM/AR(1) drift, and venue Hill diversity. $0.85/call ($0 on errors). Structural leverage fragility only; never issues directional calls or trade advice.

Perp orderbook depth × funding CUSUM × liquidation slowing-down & venue HHI — $0.85/call.

- **MCP Tool Name**: `audit_perp_liquidation_cascade_fragility`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/perp-liquidation-cascade-fragility-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/perp-liquidation-cascade-fragility-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/perp-liquidation-cascade-fragility-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/perp-liquidation-cascade-fragility-radar`
- **Category**: Market, Pricing & Business Identity (`Crypto Derivatives Market Microstructure & Structural Risk`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-perp-liquidation-cascade-fragility-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/perp-liquidation-cascade-fragility-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `symbol` *(required)* — Base crypto asset symbol for perpetual futures audit (e.g. "BTC", "ETH", "SOL", "HYPE").
- `quote_asset` — Quote asset for the perpetual pair (default "USDT").
- `primary_exchange` — Primary derivatives exchange to query for orderbook depth, funding history, and liquidation series.
- `time_range` — Lookback window for cross-exchange liquidation breakdown (default "24h").
- `token_contract_address` — Optional EVM 0x or Solana base58 token contract address to inspect top-holder concentration.
- `token_chain` — Optional blockchain network paired with token_contract_address for holder concentration.
- `x_handle` — Optional project X/Twitter handle to cross-check social mindshare crowding.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/perp-liquidation-cascade-fragility-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"symbol":"BTC","quote_asset":"USDT","primary_exchange":"binance","time_range":"24h"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/perp-liquidation-cascade-fragility-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/perp-liquidation-cascade-fragility-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-perp-liquidation-cascade-fragility-radar
