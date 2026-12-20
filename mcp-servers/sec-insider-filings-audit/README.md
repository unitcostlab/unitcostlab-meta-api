# UnitCostLab — SEC Insider Trading, Filings & Sentiment Audit (Remote MCP Server)

Use when checking US executives or directors Form 4 buying and selling against SEC EDGAR 8-K, 10-Q and 10-K filings. Supply one ticker or SEC CIK. Returns 90-day net buying/selling USD, insider clusters, EDGAR filing links and Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification.

Check 90-day insider trades against EDGAR filings and Reddit by ticker or CIK ($0.25/call).

- **MCP Tool Name**: `sec_insider_filings_audit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/sec-insider-filings-audit`
- **Category**: Compliance, Identity & Public Alerts (`US public company disclosures`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-sec-insider-filings-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` — US ticker, e.g. AAPL or BRK-B. Give exactly one of ticker or cik.
- `cik` — Issuer SEC CIK, 1–10 decimal digits, with or without leading zeros. Omit when using ticker.
- `as_of_date` — Optional YYYY-MM-DD point-in-time cutoff; excludes SEC filings, Form 4 trades and posts published after this date.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"AAPL"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/sec-insider-filings-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/sec-insider-filings-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-sec-insider-filings-audit
