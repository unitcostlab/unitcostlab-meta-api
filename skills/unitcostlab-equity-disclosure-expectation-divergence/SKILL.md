---
name: unitcostlab-equity-disclosure-expectation-divergence
description: "Point-in-Time Equity Disclosure vs Wall Street Expectation Divergence Pack — Use when auditing US stock SEC Form 4, Schedule 13D activist, and Congress disclosures vs Street consensus under strict point-in-time cutoffs. Requires ticker (optional as_of_date YYYY-MM-DD, issuer_cik, lookback_days). Returns PIT-filtered Form 4 flows, separate 13D holdings, Congress trades, excluded post-cutoff samples, and divergence verdict. $0.99/call ($0 on errors). Never counts 13D holdings as Form 4 buys or backfills current ratings onto historical dates."
homepage: https://api.unitcostlab.com/recipes/equity-disclosure-expectation-divergence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.99"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/equity-disclosure-expectation-divergence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/equity-disclosure-expectation-divergence.json
---

# Point-in-Time Equity Disclosure vs Wall Street Expectation Divergence Pack

Use when auditing US stock SEC Form 4, Schedule 13D activist, and Congress disclosures vs Street consensus under strict point-in-time cutoffs. Requires ticker (optional as_of_date YYYY-MM-DD, issuer_cik, lookback_days). Returns PIT-filtered Form 4 flows, separate 13D holdings, Congress trades, excluded post-cutoff samples, and divergence verdict. $0.99/call ($0 on errors). Never counts 13D holdings as Form 4 buys or backfills current ratings onto historical dates.

- **Audience**: Equity analysts, quant researchers, and investment committees auditing Form 4/13D/Congress flows vs Street expectations without look-ahead bias
- **Domain**: US Public Equities Disclosure & Quantitative Research
- **Pricing**: 99 credits (`$0.99` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live SEC EDGAR × Form 4 × 13D × Congress × analyst expectations
- **Live Tool Page**: https://api.unitcostlab.com/recipes/equity-disclosure-expectation-divergence
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/equity-disclosure-expectation-divergence.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-equity-disclosure-expectation-divergence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/equity-disclosure-expectation-divergence",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_equity_disclosure_expectation_divergence`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/equity-disclosure-expectation-divergence`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/equity-disclosure-expectation-divergence" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"NVDA","lookback_days":90,"include_congress":true,"include_financials":true}'
```

### Example Input JSON

```json
{
  "ticker": "NVDA",
  "lookback_days": 90,
  "include_congress": true,
  "include_financials": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
