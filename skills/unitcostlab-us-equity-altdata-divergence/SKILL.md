---
name: unitcostlab-us-equity-altdata-divergence
description: "US Equity Wall Street vs Alt-Data Divergence Radar — Use before earnings or equity trades to measure divergence between Wall Street ratings and live insider, traffic, hiring and social alt-data. Requires US stock ticker (plus optional domain, company_name and exchange). Fuses StockAnalysis, Nasdaq, MarketBeat, Finviz, SEC Form 4, Similarweb, LinkedIn and Reddit/X into a divergence score. $0.99/call ($0 on errors). Not investment advice or real-time tick quotes; built for Wall Street consensus vs multi-source alt-data."
homepage: https://api.unitcostlab.com/recipes/us-equity-altdata-divergence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.99"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-equity-altdata-divergence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-equity-altdata-divergence.json
---

# US Equity Wall Street vs Alt-Data Divergence Radar

Use before earnings or equity trades to measure divergence between Wall Street ratings and live insider, traffic, hiring and social alt-data. Requires US stock ticker (plus optional domain, company_name and exchange). Fuses StockAnalysis, Nasdaq, MarketBeat, Finviz, SEC Form 4, Similarweb, LinkedIn and Reddit/X into a divergence score. $0.99/call ($0 on errors). Not investment advice or real-time tick quotes; built for Wall Street consensus vs multi-source alt-data.

- **Audience**: Equity research analysts, hedge funds, earnings traders, and investment agents
- **Domain**: Public Equities & Alternative Data Research
- **Pricing**: 99 credits (`$0.99` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–15s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-equity-altdata-divergence
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-equity-altdata-divergence.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-equity-altdata-divergence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-equity-altdata-divergence",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_us_equity_altdata_divergence`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-equity-altdata-divergence`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-equity-altdata-divergence" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"DUOL","company_domain":"duolingo.com","company_name":"Duolingo","exchange":"NASDAQ"}'
```

### Example Input JSON

```json
{
  "ticker": "DUOL",
  "company_domain": "duolingo.com",
  "company_name": "Duolingo",
  "exchange": "NASDAQ"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
