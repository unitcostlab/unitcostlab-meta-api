# UnitCostLab — Point-in-Time Equity Disclosure vs Wall Street Expectation Divergence Pack (Remote MCP Server)

Use when auditing US stock SEC Form 4, Schedule 13D activist, and Congress disclosures vs Street consensus under strict point-in-time cutoffs. Requires ticker (optional as_of_date YYYY-MM-DD, issuer_cik, lookback_days). Returns PIT-filtered Form 4 flows, separate 13D holdings, Congress trades, excluded post-cutoff samples, and divergence verdict. $0.99/call ($0 on errors). Never counts 13D holdings as Form 4 buys or backfills current ratings onto historical dates.

Strict PIT Form 4, 13D & Congress disclosures vs Street expectations — $0.99/call.

- **MCP Tool Name**: `audit_equity_disclosure_expectation_divergence`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/equity-disclosure-expectation-divergence`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/equity-disclosure-expectation-divergence`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/equity-disclosure-expectation-divergence.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/equity-disclosure-expectation-divergence`
- **Category**: Compliance, Identity & Public Alerts (`US Public Equities Disclosure & Quantitative Research`)
- **Pricing**: $0.99 / call (99 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-equity-disclosure-expectation-divergence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/equity-disclosure-expectation-divergence",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US listed equity ticker symbol (e.g. "AAPL", "NVDA", "MSFT").
- `issuer_cik` — Optional numeric SEC EDGAR CIK override if ticker resolution is ambiguous.
- `as_of_date` — Optional strict point-in-time cutoff date (YYYY-MM-DD). Filings first disclosed after as_of_date are excluded even if event_date is earlier.
- `lookback_days` — Disclosure lookback window in calendar days ending on as_of_date (default 90).
- `include_congress` — Include US Congressional STOCK Act disclosures in the point-in-time audit (default true).
- `include_financials` — Include recent Nasdaq financial snapshot alongside analyst consensus (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/equity-disclosure-expectation-divergence \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"NVDA","lookback_days":90,"include_congress":true,"include_financials":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/equity-disclosure-expectation-divergence
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/equity-disclosure-expectation-divergence.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-equity-disclosure-expectation-divergence
