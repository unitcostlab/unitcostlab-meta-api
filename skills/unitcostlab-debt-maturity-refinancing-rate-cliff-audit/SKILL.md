---
name: unitcostlab-debt-maturity-refinancing-rate-cliff-audit
description: "Corporate Low-Coupon Debt Maturity Wall & Refinancing Cliff Stress Test — Use when evaluating a leveraged US company to stress-test whether upcoming low-coupon debt maturities trigger an interest-coverage cliff below 1.0x. Requires ticker (US public stock symbol). Returns unrestricted cash vs 12m maturing debt, legacy coupon vs FRED repriced yield, pro-forma coverage cliff, and insolvency veto. $0.50/call ($0 on errors). Corporate debt maturity wall and interest-rate cliff stress test only; not credit rating agency advice."
homepage: https://api.unitcostlab.com/recipes/debt-maturity-refinancing-rate-cliff-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/debt-maturity-refinancing-rate-cliff-audit.json
---

# Corporate Low-Coupon Debt Maturity Wall & Refinancing Cliff Stress Test

Use when evaluating a leveraged US company to stress-test whether upcoming low-coupon debt maturities trigger an interest-coverage cliff below 1.0x. Requires ticker (US public stock symbol). Returns unrestricted cash vs 12m maturing debt, legacy coupon vs FRED repriced yield, pro-forma coverage cliff, and insolvency veto. $0.50/call ($0 on errors). Corporate debt maturity wall and interest-rate cliff stress test only; not credit rating agency advice.

- **Audience**: Credit analysts, distressed-debt investors, and equity buyers stress-testing legacy low-coupon debt repricing into current corporate bond yields
- **Domain**: Corporate Credit Solvency, Refinancing Wall & Equity Dilution Risk
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s balance sheet debt × FRED corporate yield × SEC filings × short interest
- **Live Tool Page**: https://api.unitcostlab.com/recipes/debt-maturity-refinancing-rate-cliff-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/debt-maturity-refinancing-rate-cliff-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-debt-maturity-refinancing-rate-cliff-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_corporate_debt_maturity_rate_cliff`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/debt-maturity-refinancing-rate-cliff-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"AMC"}'
```

### Example Input JSON

```json
{
  "ticker": "AMC"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
