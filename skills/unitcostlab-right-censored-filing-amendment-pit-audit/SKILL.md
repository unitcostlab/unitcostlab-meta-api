---
name: unitcostlab-right-censored-filing-amendment-pit-audit
description: "SEC Late-Filing (NT 10-K/Q), Restatement & Right-Censoring Risk Audit — Use before trusting low multiples on a US stock to verify delayed NT 10-K/Q filings, 10-K/A restatements, or auditor exits. Requires ticker_or_cik (US ticker or SEC CIK). Returns NT late filings, /A amendments, Item 4.02 non-reliance, auditor turnover, delisting alerts, and accounting veto. $0.50/call ($0 on errors). SEC filing timeliness and restatement audit only; not legal or trading advice."
homepage: https://api.unitcostlab.com/recipes/right-censored-filing-amendment-pit-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/right-censored-filing-amendment-pit-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/right-censored-filing-amendment-pit-audit.json
---

# SEC Late-Filing (NT 10-K/Q), Restatement & Right-Censoring Risk Audit

Use before trusting low multiples on a US stock to verify delayed NT 10-K/Q filings, 10-K/A restatements, or auditor exits. Requires ticker_or_cik (US ticker or SEC CIK). Returns NT late filings, /A amendments, Item 4.02 non-reliance, auditor turnover, delisting alerts, and accounting veto. $0.50/call ($0 on errors). SEC filing timeliness and restatement audit only; not legal or trading advice.

- **Audience**: Quant screens, fundamental equity investors, and credit teams preventing right-censored stale valuation traps on companies delaying 10-K/Q filings or restating prior accounts
- **Domain**: Point-in-Time Financial Integrity & Accounting Governance Risk
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–16s SEC EDGAR filing stream × Nasdaq filings × accounting headlines × sentiment/short
- **Live Tool Page**: https://api.unitcostlab.com/recipes/right-censored-filing-amendment-pit-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/right-censored-filing-amendment-pit-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-right-censored-filing-amendment-pit-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/right-censored-filing-amendment-pit-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_sec_late_filing_and_restatement_pit`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/right-censored-filing-amendment-pit-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/right-censored-filing-amendment-pit-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker_or_cik":"CELH"}'
```

### Example Input JSON

```json
{
  "ticker_or_cik": "CELH"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
