---
name: unitcostlab-us-earnings-options-squeeze-radar
description: "US Earnings Options Implied vs Realized Move & Short Squeeze Radar — Use before US stock earnings to compare ATM options implied move against historical post-earnings swings and measure short-squeeze pressure. Requires ticker (optional include_reddit_sentiment). Returns ATM implied move, split-safe realized earnings moves, IV/realized ratio, EPS beat rate, short float %, and squeeze tier. $0.79/call ($0 on errors). Market positioning analytics only; rejects >25% illiquid ATM spreads and excludes split artifacts."
homepage: https://api.unitcostlab.com/recipes/us-earnings-options-squeeze-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.79"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-earnings-options-squeeze-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-earnings-options-squeeze-radar.json
---

# US Earnings Options Implied vs Realized Move & Short Squeeze Radar

Use before US stock earnings to compare ATM options implied move against historical post-earnings swings and measure short-squeeze pressure. Requires ticker (optional include_reddit_sentiment). Returns ATM implied move, split-safe realized earnings moves, IV/realized ratio, EPS beat rate, short float %, and squeeze tier. $0.79/call ($0 on errors). Market positioning analytics only; rejects >25% illiquid ATM spreads and excludes split artifacts.

- **Audience**: Options traders, event-driven hedge funds, and equity analysts pricing earnings straddles and short-squeeze risk
- **Domain**: US Equities Derivatives & Event-Driven Research
- **Pricing**: 79 credits (`$0.79` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–15s live options chain × 2y OHLCV × earnings history × short interest × 13F ownership
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-earnings-options-squeeze-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-earnings-options-squeeze-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-earnings-options-squeeze-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-earnings-options-squeeze-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_us_earnings_options_squeeze`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-earnings-options-squeeze-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-earnings-options-squeeze-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"NVDA","include_reddit_sentiment":true}'
```

### Example Input JSON

```json
{
  "ticker": "NVDA",
  "include_reddit_sentiment": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
