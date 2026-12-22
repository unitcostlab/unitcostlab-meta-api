---
name: unitcostlab-dividend-trap-cashflow-conservation-audit
description: "High-Yield Equity Dividend Trap, Cash-Flow Conservation & Yield-Illusion Audit — Use before buying a high-yield dividend stock to check whether cash dividends are covered by SEC XBRL FCF or funded by debt and price collapse. Requires ticker (optional issuer_cik, sector_type). Returns FCF conservation coverage, debt-funded dividend trap veto, Price yield decomposition, and short/institutional data. $0.75/call ($0 on errors). Dividend cash-flow conservation diagnostics only; not personalized investment advice."
homepage: https://api.unitcostlab.com/recipes/dividend-trap-cashflow-conservation-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/dividend-trap-cashflow-conservation-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/dividend-trap-cashflow-conservation-audit.json
---

# High-Yield Equity Dividend Trap, Cash-Flow Conservation & Yield-Illusion Audit

Use before buying a high-yield dividend stock to check whether cash dividends are covered by SEC XBRL FCF or funded by debt and price collapse. Requires ticker (optional issuer_cik, sector_type). Returns FCF conservation coverage, debt-funded dividend trap veto, Price yield decomposition, and short/institutional data. $0.75/call ($0 on errors). Dividend cash-flow conservation diagnostics only; not personalized investment advice.

- **Audience**: Income investors, dividend ETF screens, and equity analysts catching debt-funded dividends and price-collapse yield traps
- **Domain**: Income Equities Fundamental Solvency & Dividend Cut Risk
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–22s live SEC XBRL cash flows × dividend history × income statement × institutional/short
- **Live Tool Page**: https://api.unitcostlab.com/recipes/dividend-trap-cashflow-conservation-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/dividend-trap-cashflow-conservation-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-dividend-trap-cashflow-conservation-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/dividend-trap-cashflow-conservation-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_dividend_trap_cashflow_conservation`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/dividend-trap-cashflow-conservation-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/dividend-trap-cashflow-conservation-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"VZ","sector_type":"corporate"}'
```

### Example Input JSON

```json
{
  "ticker": "VZ",
  "sector_type": "corporate"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
