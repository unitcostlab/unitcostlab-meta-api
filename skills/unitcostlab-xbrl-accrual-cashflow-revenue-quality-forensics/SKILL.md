---
name: unitcostlab-xbrl-accrual-cashflow-revenue-quality-forensics
description: "SEC XBRL Earnings Accrual Bloat vs Operating Cash-Flow Forensics — Use when auditing a US stock whose EPS beats estimates to check whether operating cash flow and receivables DSO diverge from paper net income. Requires ticker_or_cik (US ticker or SEC CIK). Returns GAAP net income vs operating cash flow gap, Sloan accrual ratio, DSO spike, SBC revenue share, and earnings-quality verdict. $0.55/call ($0 on errors). Forensic accounting accrual and cash-flow quality audit only; not buy/sell investment advice."
homepage: https://api.unitcostlab.com/recipes/xbrl-accrual-cashflow-revenue-quality-forensics
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.55"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics
  openapi_url: https://api.unitcostlab.com/openapi/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.json
---

# SEC XBRL Earnings Accrual Bloat vs Operating Cash-Flow Forensics

Use when auditing a US stock whose EPS beats estimates to check whether operating cash flow and receivables DSO diverge from paper net income. Requires ticker_or_cik (US ticker or SEC CIK). Returns GAAP net income vs operating cash flow gap, Sloan accrual ratio, DSO spike, SBC revenue share, and earnings-quality verdict. $0.55/call ($0 on errors). Forensic accounting accrual and cash-flow quality audit only; not buy/sell investment advice.

- **Audience**: Equity analysts, long/short funds, and investors catching channel-stuffing, receivable bloat, and paper EPS beating consensus while operating cash flow turns negative
- **Domain**: Public Equity Forensic Accounting & Earnings Quality
- **Pricing**: 55 credits (`$0.55` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s SEC XBRL × Nasdaq financials × multi-period statements × short interest
- **Live Tool Page**: https://api.unitcostlab.com/recipes/xbrl-accrual-cashflow-revenue-quality-forensics
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-xbrl-accrual-cashflow-revenue-quality-forensics": {
      "url": "https://api.unitcostlab.com/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_sec_xbrl_cashflow_accrual_divergence`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker_or_cik":"SMCI"}'
```

### Example Input JSON

```json
{
  "ticker_or_cik": "SMCI"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
