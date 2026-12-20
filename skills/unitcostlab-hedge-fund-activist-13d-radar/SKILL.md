---
name: unitcostlab-hedge-fund-activist-13d-radar
description: "Activist 13D/13F, Congressional Trades & Insider Convergence Radar — Use when detecting activist 13D stakes, US Congressional STOCK Act trades and Form 4 insider convergence on a US stock ticker. Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). Fuses SEC 13D activist filings, Congress trades, Form 4 insider flow and MarketBeat ratings into a smart-money convergence verdict. $0.75/call ($0 on errors). Not for investment advice, trade execution, or non-US exchange disclosures."
homepage: https://api.unitcostlab.com/recipes/hedge-fund-activist-13d-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/hedge-fund-activist-13d-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/hedge-fund-activist-13d-radar.json
---

# Activist 13D/13F, Congressional Trades & Insider Convergence Radar

Use when detecting activist 13D stakes, US Congressional STOCK Act trades and Form 4 insider convergence on a US stock ticker. Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). Fuses SEC 13D activist filings, Congress trades, Form 4 insider flow and MarketBeat ratings into a smart-money convergence verdict. $0.75/call ($0 on errors). Not for investment advice, trade execution, or non-US exchange disclosures.

- **Audience**: Event-driven funds, equity analysts, quantitative traders, and family offices
- **Domain**: Public Equities & Smart-Money Flow Intelligence
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–12s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/hedge-fund-activist-13d-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/hedge-fund-activist-13d-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-hedge-fund-activist-13d-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/hedge-fund-activist-13d-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `scan_activist_13d_and_congress_flow`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/hedge-fund-activist-13d-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/hedge-fund-activist-13d-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"NVDA","chamber":"house"}'
```

### Example Input JSON

```json
{
  "ticker": "NVDA",
  "chamber": "house"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
