---
name: unitcostlab-sec-insider-filings-audit
description: "SEC Insider Trading, Filings & Sentiment Audit — Use when checking US executives or directors Form 4 buying and selling against SEC EDGAR 8-K, 10-Q and 10-K filings. Supply one ticker or SEC CIK. Returns 90-day net buying/selling USD, insider clusters, EDGAR filing links and Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification."
homepage: https://api.unitcostlab.com/recipes/sec-insider-filings-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json
---

# SEC Insider Trading, Filings & Sentiment Audit

Use when checking US executives or directors Form 4 buying and selling against SEC EDGAR 8-K, 10-Q and 10-K filings. Supply one ticker or SEC CIK. Returns 90-day net buying/selling USD, insider clusters, EDGAR filing links and Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification.

- **Audience**: Equity research analysts and disclosure monitoring teams
- **Domain**: US public company disclosures
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–20s live SEC and trade lookup
- **Live Tool Page**: https://api.unitcostlab.com/recipes/sec-insider-filings-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-sec-insider-filings-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `sec_insider_filings_audit`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/sec-insider-filings-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"AAPL"}'
```

### Example Input JSON

```json
{
  "ticker": "AAPL"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
