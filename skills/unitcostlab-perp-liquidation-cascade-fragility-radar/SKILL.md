---
name: unitcostlab-perp-liquidation-cascade-fragility-radar
description: "Perpetual Futures Liquidation Cascade & Market Fragility Radar — Use before sizing perpetual futures leverage to detect funding CUSUM drift, critical slowing down, thin orderbooks, and venue fragility. Requires symbol (optional quote_asset, primary_exchange, time_range). Returns fragility state, orderbook depth vs liquidations, funding CUSUM/AR(1) drift, and venue Hill diversity. $0.85/call ($0 on errors). Structural leverage fragility only; never issues directional calls or trade advice."
homepage: https://api.unitcostlab.com/recipes/perp-liquidation-cascade-fragility-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/perp-liquidation-cascade-fragility-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/perp-liquidation-cascade-fragility-radar.json
---

# Perpetual Futures Liquidation Cascade & Market Fragility Radar

Use before sizing perpetual futures leverage to detect funding CUSUM drift, critical slowing down, thin orderbooks, and venue fragility. Requires symbol (optional quote_asset, primary_exchange, time_range). Returns fragility state, orderbook depth vs liquidations, funding CUSUM/AR(1) drift, and venue Hill diversity. $0.85/call ($0 on errors). Structural leverage fragility only; never issues directional calls or trade advice.

- **Audience**: Crypto risk desks, perp traders, and DeFi treasury managers auditing liquidation cascade fragility before adding leverage
- **Domain**: Crypto Derivatives Market Microstructure & Structural Risk
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live exchange orderbook × funding history × liquidation venues × DeFi derivatives
- **Live Tool Page**: https://api.unitcostlab.com/recipes/perp-liquidation-cascade-fragility-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/perp-liquidation-cascade-fragility-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-perp-liquidation-cascade-fragility-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/perp-liquidation-cascade-fragility-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_perp_liquidation_cascade_fragility`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/perp-liquidation-cascade-fragility-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/perp-liquidation-cascade-fragility-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"symbol":"BTC","quote_asset":"USDT","primary_exchange":"binance","time_range":"24h"}'
```

### Example Input JSON

```json
{
  "symbol": "BTC",
  "quote_asset": "USDT",
  "primary_exchange": "binance",
  "time_range": "24h"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
